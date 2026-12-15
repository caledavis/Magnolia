<p align="center">
  <img src="magnoliaicon.png" alt="Magnolia" width="160">
</p>

# Magnolia: Free and powerful qualitative data analysis software

**Official website:** [www.caledavis.eu/magnolia.html](https://www.caledavis.eu/magnolia.html)

**Download the latest version:**

- [macOS — Apple Silicon](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-mac-arm64.dmg)
- [macOS — Intel](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-mac-x64.dmg)
- [Windows — Microsoft Store](https://apps.microsoft.com/store/detail/9N8JRC790QDX) (signed by Microsoft, and updated by the Store)
- [Windows](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-win-x64.exe) (installs for your user account — no admin rights needed, so it works on managed or work computers)
- [Windows — MSI](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-win-x64.msi) (for IT teams installing Magnolia on managed computers: see [For IT administrators](https://caledavis.github.io/Magnolia/guide/itadmins))
- [Linux — AppImage](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-linux-x86_64.AppImage) (see [Troubleshooting](#troubleshooting) if it fails to launch)
- [Linux — .deb](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-linux-amd64.deb) (Debian/Ubuntu)
- [Linux — .rpm](https://github.com/caledavis/Magnolia/releases/latest/download/Magnolia-linux-x86_64.rpm) (Fedora/openSUSE/RHEL)

Magnolia is free and open-source qualitative data analysis software released under the European Union Public Licence (EUPL).

<p align="center">
  <img src="screenshot-interface.webp" alt="The Magnolia interface, with a coded interview open" width="49%">
  <img src="screenshot-codedpdf.webp" alt="A coded PDF in Magnolia" width="49%">
</p>

It is designed to be powerful, while also intuitive.

Most existing qualitative data analysis software suffers from one of two problems. It is either:
- prohibitively expensive for many researchers and requires a subscription (costing upwards of 240 EUR per year!); or, 
- lacking the tools researchers need to analyse the data in the way they want.

Magnolia aims to address both of these problems. The principles of open science are not advanced if the tools people need to research are available only to those who can afford them.

Hopefully, Magnolia will allow you to regain some digital sovereignty over your research!

## Licence

Magnolia is free and released under the European Union Public Licence. This means that everyone is free to use Magnolia, reproduce it, change it, and make their changes available to others (among other things). Importantly, if Magnolia or a derivative of it is distributed, it must also be done under the EUPL licence and the source code must be made freely available.

This ensures that Magnolia remains free for everyone, and disincentivises companies from profiting off it.

## Powerful coding, powerful queries

<p align="center">
  <img src="screenshot-queryresults.webp" alt="Query results in Magnolia, listing the matching passages in each document" width="100%">
</p>

Magnolia's intuitive, graphical query builder lets you build powerful queries to explore your data.

You can save your queries for later, and see the results update in real-time—even while coding data.

You can selectively apply queries to specific documents, types of documents, documents in specific folders, and/or documents with specific tags. 

## A rich suite of analysis tools

<p align="center">
  <img src="screenshot-codecooccurrences.webp" alt="A code co-occurrence grid in Magnolia" width="750">
</p>

Magnolia's rich suite of analytical tools allow you to interrogate your data. You can selectively apply these tools to specific documents, types of documents, documents in specific folders, and/or documents with specific tags.  

- **Relationships:** Map anything and everything. Just drag it to the canvas! Everything on your canvas is interactive; just double-click and you will be taken there. You can even export your map as an SVG file.

- **Codes in Documents:** Easily see which codes exist in which documents.

- **Framework Matrix:** Summarise coded information in a Framework Matrix, 

- **Results in Documents:** Want to see how different queries produce different results? Easily see how many results different queries produce for each document in your project. 

- **Code Co-Occurrences:** See which codes overlap with each other. 

- **Code Orders:** Explore the order codes appear in your data. 

- **Code Frequencies:** Easily see how much of each document is covered by particular codes.

- **Word Frequencies:** See which words appear how often, in whole documents or only in the passages coded with particular codes. See the data displayed as a chart or a word cloud.

- **Word Combinations:** See which words go together: phrases that repeat, the words that tend to appear in the same sentences as a word you choose, and a word tree of everything that comes before and after it.

- **Reports:** Combine analysis results, documents, queries, and more into a PDF report.

## Easily transcribe audio and video

Transcribing audio and video makes it much easier to code.

Magnolia lets you transcribe audio and video. Naturally, you can do this with a foot pedal. Simply map keys to your foot pedal's buttons and then tell Magnolia that those keys are used to play, fast-forward, and rewind. Easy! There's no need for separate software.

Magnolia does not include AI transcription.

<p align="center">
  <img src="screenshot-transcript.webp" alt="An audio transcript being coded in Magnolia" width="750">
</p>

## Intuitive video coding

Qualitative researchers know that videos capture more than just words. The picture is also important! Because of this, Magnolia syncs your video codes to timestamps. 

This means that when you code a transcript, your codes also appear in the video timeline. If you code in the video timeline, your codes also appear in the transcript. The transcript and the video are linked!

## Support for survey data

<p align="center">
  <img src="screenshot-surveys.webp" alt="The survey summary page in Magnolia" width="750">
</p>

Other QDA software breaks your survey responses into individual documents. Magnolia doesn't!

Magnolia's survey summary page allows you to easily see the results of your survey at a glance. See which percentage of respondents answered each question, or selected which options. Numerical data is presented as box plots (with the number of respondents, the mean, median, and mode). Go deeper into each respondent's answers, or compare how different respondents answered a question. 

You can also export a report with all your survey data.

## Native QDPX support

Magnolia reads and writes the QDPX format as standard. This is the open standard for qualitative data analysis. Other software defaults to proprietary formats. Magnolia does not!

Of course, there are some features in Magnolia which the QDPX format does not support. Magnolia overcomes this problem by including the Magnolia-specific features in a special part of the QDPX file. This means that other software (such as Atlas.ti and MAXQDA) can open Magnolia files without any problem, and will just ignore the Magnolia-specific features. 

## Supported document types

- Text: .txt, .md, .markdown, .pdf, .docx, .rtf, .odt (Magnolia converts .docx, .rtf, and .odt files to .pdf when they are imported)
- Images: .jpg, .jpeg, .png, .gif, .webp, .tif, .tiff, .heic, .heif 
- Audio: .wav, .mp3, .ogg, .flac, .m4a, .aac
- Video: .mp4, .mov
- Surveys: .csv, .xlsx

## AI, but in an "it's there if you want it" way
AI in qualitative research is controversial. Some people love it, others hate it, some are ambivalent.

Magnolia does allow you to use your desktop AI app to suggest codes and codings, but that's it (in other words, it has an MCP server). There's no in-built chat feature and you have to use your own AI subscription. So it's there if you want it, and if you don't, you probably won't notice it.

If your AI app does suggest a code or coding, you have to manually approve it. These additions are then marked to identify that they were added by you and the AI, so you can remember what the AI helped you with. Magnolia also records this to your project's logbook.

## Troubleshooting

### Linux AppImage fails with "error loading libfuse.so.2"

AppImages need **libfuse2** to mount themselves at launch. Several recent
distros (Fedora 41+, Ubuntu 24.04+, and others) no longer ship it by default,
so the AppImage fails immediately with:

```
dlopen(): error loading libfuse.so.2
AppImages require FUSE to run.
```

Two ways to fix it:

- **Use the .deb or .rpm package instead** — they install their own
  dependencies automatically and don't need FUSE. See the download links
  above.
- **Or install libfuse2** and keep using the AppImage:
  - Fedora/RHEL: `sudo dnf install fuse-libs`
  - Ubuntu/Debian: `sudo apt install libfuse2`
  - Arch: `sudo pacman -S fuse2`
