//! Atomic .qdpx writing.
//!
//! The archive streams into a sibling temp file which is fsynced and then
//! renamed over the target (`util::replace_file`). The rename is atomic on
//! every platform, so a crash or quit mid-save can never leave a
//! half-written project behind — worst case is a stray `.tmp` beside an
//! intact original.

use std::fs::File;
use std::io::{BufReader, BufWriter, Write};
use std::path::{Path, PathBuf};
use crate::binary_store::MediaSource;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

pub struct AtomicZip {
    zip: Option<ZipWriter<BufWriter<File>>>,
    tmp: PathBuf,
    target: PathBuf,
}

/// Already-compressed media gains nothing from deflate; store it as-is.
fn is_precompressed(name: &str) -> bool {
    let ext = crate::util::ext_of(name);
    matches!(
        ext.as_str(),
        "pdf"
            | "jpg"
            | "jpeg"
            | "png"
            | "gif"
            | "webp"
            | "mp3"
            | "m4a"
            | "aac"
            | "ogg"
            | "flac"
            | "mp4"
            | "mov"
            | "avi"
            | "audio"
            | "heic"
    )
}

fn options_for(name: &str) -> SimpleFileOptions {
    let method = if is_precompressed(name) {
        CompressionMethod::Stored
    } else {
        CompressionMethod::Deflated
    };
    SimpleFileOptions::default()
        .compression_method(method)
        .large_file(false)
}

impl AtomicZip {
    pub fn create(target: &Path) -> std::io::Result<Self> {
        let tmp = PathBuf::from(format!(
            "{}.{}.tmp",
            target.display(),
            crate::util::new_guid()
        ));
        let file = File::create(&tmp)?;
        Ok(AtomicZip {
            zip: Some(ZipWriter::new(BufWriter::new(file))),
            tmp,
            target: target.to_path_buf(),
        })
    }

    fn zip(&mut self) -> &mut ZipWriter<BufWriter<File>> {
        self.zip.as_mut().expect("zip already finished")
    }

    pub fn add(&mut self, name: &str, bytes: &[u8]) -> std::io::Result<()> {
        let opts = options_for(name).large_file(bytes.len() as u64 >= u32::MAX as u64);
        self.zip()
            .start_file(name, opts)
            .map_err(std::io::Error::other)?;
        self.zip().write_all(bytes)
    }

    /// Add an entry uncompressed, whatever its name (the lock slot, which is
    /// later rewritten in place).
    pub fn add_stored(&mut self, name: &str, bytes: &[u8]) -> std::io::Result<()> {
        let opts = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Stored)
            .large_file(false);
        self.zip()
            .start_file(name, opts)
            .map_err(std::io::Error::other)?;
        self.zip().write_all(bytes)
    }

    /// Add an entry from wherever its bytes are, copying a file a buffer at
    /// a time rather than reading it into memory first.
    pub fn add_source(&mut self, name: &str, source: &MediaSource) -> std::io::Result<()> {
        let (Some((path, offset)), len) = (source.file(), source.len()) else {
            let MediaSource::Memory(bytes) = source else { unreachable!() };
            return self.add(name, bytes);
        };
        use std::io::{Read, Seek, SeekFrom};
        let mut f = File::open(path)?;
        f.seek(SeekFrom::Start(offset))?;
        let opts = options_for(name).large_file(len >= u32::MAX as u64);
        self.zip()
            .start_file(name, opts)
            .map_err(std::io::Error::other)?;
        let copied = std::io::copy(&mut f.take(len), self.zip())?;
        if copied != len {
            return Err(std::io::Error::new(
                std::io::ErrorKind::UnexpectedEof,
                format!("{} ended early", path.display()),
            ));
        }
        Ok(())
    }

    /// Copy an entry from another archive without recompressing it — a
    /// multi-GB video carried forward costs one sequential copy.
    pub fn copy_from(
        &mut self,
        src: &mut ZipArchive<BufReader<File>>,
        src_name: &str,
        new_name: &str,
    ) -> std::io::Result<()> {
        let entry = src.by_name(src_name).map_err(std::io::Error::other)?;
        self.zip()
            .raw_copy_file_rename(entry, new_name)
            .map_err(std::io::Error::other)
    }

    /// Finish, fsync and atomically move into place.
    pub fn commit(mut self) -> std::io::Result<()> {
        let result = (|| {
            let writer = self
                .zip
                .take()
                .unwrap()
                .finish()
                .map_err(std::io::Error::other)?;
            let file = writer.into_inner().map_err(|e| e.into_error())?;
            // The new file takes the old one's permissions, so a project
            // shared through a group-writable folder stays writable by the
            // group (the temp file was made with the default ones). Owner
            // and group can't be carried over without privileges: the file
            // becomes the saver's, as any program's atomic save makes it.
            // Only the read/write/execute bits, and the owner can always
            // write it (the project lock is written into it in place). And
            // never at the cost of the save: macOS refuses the sticky bit on
            // a file, and some network and FAT volumes refuse any change.
            #[cfg(unix)]
            if let Ok(meta) = std::fs::metadata(&self.target) {
                use std::os::unix::fs::PermissionsExt;
                let mode = (meta.permissions().mode() & 0o777) | 0o200;
                let _ = file.set_permissions(std::fs::Permissions::from_mode(mode));
            }
            file.sync_all()?;
            drop(file);
            crate::util::replace_file(&self.tmp, &self.target)
        })();
        if result.is_err() {
            let _ = std::fs::remove_file(&self.tmp);
        }
        result
    }
}

impl Drop for AtomicZip {
    fn drop(&mut self) {
        // Abandoned before commit (error path): clean up the temp file.
        if self.zip.take().is_some() {
            let _ = std::fs::remove_file(&self.tmp);
        }
    }
}
