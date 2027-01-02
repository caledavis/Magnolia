# Code Frequencies

The Code Frequencies tool allows you to see how much each code is used in each document. Codes make up the rows of the table, and documents make up the columns. Each cell shows a percentage: either the code's share of the coding in that document, or how much of the document the code covers.

Where [Codes in Documents](/guide/codesindocuments) counts *how many times* a code is applied, Code Frequencies measures *how much* of a document it covers. A single long passage and ten short ones can count very differently, but cover the same amount.

**To open Code Frequencies:**

1. Click the `Analyse` tab in the ribbon.

2. Click `Code Frequencies`.

The tool contains:
- The [Document Selector](/guide/documentselector)
- The [Grouped by](/guide/grouping) function

## Adding codes

**To add codes:**

1. Drag the codes from the Code Browser into the `Results` box.

2. The results appear as a bar chart. Click `Table` to see each code as a row in a table, with subcodes indented beneath their parent code.

3. To remove a code, click the `x` beside its name. In the `Grid`, point at the code's block and click the `x` in its corner. Very small blocks don't have an `x`, so remove those codes in another view.

## Reading the results

<figure>
     <img src="./images/CodeFrequenciesGrid.png" alt="The frequency table.">
     <figcaption>The frequency table, grouped by the Student type tag category.</figcaption>
</figure>

Each cell of the table shows a percentage for that code in that document. What it is a percentage *of* is up to you.

### What 100% means

**To choose what the percentages are a percentage of:**

1. Click one of the buttons beside `100% =`, above the results. Your choice applies to every view.

| Option | Each percentage is |
| --- | --- |
| `Codings` | The code's share of the coding, among the codes in the analysis. In each document, the percentages add up to 100%. New analyses start on this option. |
| `Document Length` | How much of the document the code covers. The percentages don't usually add up to 100%, because some of the document may not be coded, and codes can overlap. |

Think of it as two different questions. `Codings` asks "of everything I coded here, how much was about this?", while `Document Length` asks "how much of this document was about this?"

::: info
If you saved an analysis in an earlier version of Magnolia, it stays on `Document Length`, so its percentages don't change.
:::

### How coverage is measured

Both options begin with how much of each document a code covers. Where selections coded with the same code overlap, the overlapping part is only counted once.

If you group your documents, a column that holds more than one document is worked out from the average of its documents' percentages. Each document counts equally, however long it is. When `100% =` is set to `Document Length`, the column's heading is marked `(average)`.

How coverage is measured depends on the type of document:

| Document type | Percentage of |
| --- | --- |
| Text | The characters in the document |
| Audio and video | The length of the recording (see below) |
| PDF (text selections) | The text in the PDF |
| PDF (box selections) | The area of all of the PDF's pages |
| Image | The area of the image |
| Survey | The text of the open-ended answers |

::: info
Images and box selections are measured by area. If a code's boxes cover half of an image, that code covers 50% of the image. If a code has both text and box selections in a PDF, its percentage is the average of the two. You can see these rules at any time by clicking the `ⓘ` button above the table.
:::

For audio and video, a coding made on the timeline counts for the time it covers. A coding made on the transcript counts for the transcript lines it covers, using the times of those lines. If any coding can't be placed in time, because the transcript has no timestamps, Magnolia measures the percentage of the transcript's text instead.

If Magnolia can't read the size of an image or a PDF's pages, or the length of a recording, from its file, it estimates it from what has been coded. The documents it has estimated are named below the table.

<figure>
     <img src="./images/CodeFrequenciesInfo.png" alt="The explanation of how frequencies are calculated.">
     <figcaption>Clicking the ⓘ button explains how the percentages are calculated.</figcaption>
</figure>

## Changing the view

The buttons beside `Results` change how the results are shown. New analyses start on `Bar Chart`.

| View | Shows |
| --- | --- |
| `Table` | The percentages, as numbers |
| `Visual` | The same table, with each percentage drawn as a coloured square. The higher the percentage, the larger and stronger the square. |
| `Bar Chart` | A bar for each code, for one document or group at a time, longest first. Codes that aren't used there are at the bottom, at 0%. |
| `Grid` | A rectangle divided between the codes, for one document or group at a time. The more a code is used, the more of the rectangle it fills. |

<figure>
     <img src="./images/CodeFrequenciesVisual.png" alt="The Code Frequencies Visual view.">
     <figcaption>The Visual view.</figcaption>
</figure>

<figure>
     <img src="./images/CodeFrequenciesChart.png" alt="The Code Frequencies bar chart.">
     <figcaption>The Bar Chart view.</figcaption>
</figure>

<figure>
     <img src="./images/CodeFrequenciesBlocks.png" alt="The Code Frequencies grid.">
     <figcaption>The Grid view.</figcaption>
</figure>

When `100% =` is set to `Document Length`, the Grid also has a grey block showing how much of the document is `Not coded with the selected codes`. Anything you coded only with other codes counts as not coded here. There are no selections behind this block, so you can't click it.

**To choose what the Bar Chart or Grid shows:**

1. Click a document or group in the list on the left; or,

2. Click `All`, at the top of the list, to see all of your documents together. Each document counts equally, however long it is.

If your codes have subcodes, tick `Nest Subcodes` in the Bar Chart to place each subcode beneath its parent code.

## Exploring the results

Click any cell, or any bar or block in the charts, to see the selections coded with that code in that document. The selections appear in the Query Results pane.

## Saving and exporting

You can save the analysis by clicking `Save Analysis`. It appears in the Saved Analyses Panel. If you make changes later, click `Update Analysis` to save them.

You can export the table as a spreadsheet by clicking `Export CSV`, and the Bar Chart or Grid as an image by clicking `Export SVG`.

You can also add the analysis to a [Report](/guide/reports) by dragging it from the Saved Analyses Panel into the report. The report can include the table, the Bar Chart and the Grid (see [Analysis options](/guide/reports#analysis-options)).
