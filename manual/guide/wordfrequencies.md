# Word Frequencies

The Word Frequencies tool allows you to see which words appear most often in your documents, in the passages you have coded with particular codes, or in the results of your saved queries. It shows the most frequent words as a table, a bar chart or a word cloud, and lets you compare how often each document or group uses them.

**To open Word Frequencies:**

1. Click the `Analyse` tab in the ribbon.

2. Click `Word Frequencies`.

The tool contains:
- The `Count words in` choice
- The [Document Selector](/guide/documentselector) (when counting the words in documents or coded passages)
- The [Grouped by](/guide/grouping) function (when counting the words in documents)

## Choosing what to count

Use `Count words in` to choose what Magnolia reads:
- `Documents` counts the words in the whole of each selected document;
- `Coded Passages` counts only the words in the passages you have coded with particular codes; or,
- `Query Results` counts only the words in the results of your saved [queries](/guide/querying).

### Coded passages

Counting coded passages lets you compare how people talk about different things. Think of it as reading only the highlighted parts of your documents. For example, you could compare the words used in passages coded *Belonging & Connection* with those coded *Isolation & loneliness*.

**To count the words in coded passages:**

1. Click `Coded Passages`; and,

2. Drag one or more codes from the Code Browser into the `Coded with` box.

<figure>
     <img src="./images/WordFrequenciesCoded.png" alt="Counting the words in the passages coded with two codes.">
     <figcaption>Counting the words in the passages coded with two codes.</figcaption>
</figure>

Each code becomes its own column in the results table, so you can compare the codes word by word. The `All` column counts the passages of all the codes together. In the `Bar Chart` and `Word Cloud`, click a code in the list to see its own most frequent words.

<figure>
     <img src="./images/WordFrequenciesCodedChart.png" alt="The results, with a column for each code.">
     <figcaption>The results, with a column for each code.</figcaption>
</figure>

| Option | Use |
| --- | --- |
| `And subcodes` | Includes the passages coded with each code's subcodes. It is ticked by default. |

A passage coded with two of your codes counts towards both codes' columns, but only once in `All`. Passages that overlap are only counted once.

The [Document Selector](/guide/documentselector) still applies: only the passages in the selected documents are counted. In surveys, only the passages in the selected questions and respondents are counted.

::: tip
Boxes drawn on PDFs and images have no text, so they can't be counted. Magnolia tells you how many boxes it has left out.
:::

### Query results

Counting query results lets you look at the words in exactly the passages a query finds. For example, a query for the passages where *Unpaid placements & internships* overlaps with *Cost of living & housing* finds where students talk about both at once; counting the words in its results shows how they talk about it.

**To count the words in query results:**

1. Click `Query Results`; and,

2. Drag one or more saved queries from the Saved Queries Panel into the `From these queries` box.

The number beside each query shows how many results it found.

<figure>
     <img src="./images/WordFrequenciesQuery.png" alt="Counting the words in the results of two saved queries.">
     <figcaption>Counting the words in the results of two saved queries.</figcaption>
</figure>

Each query searches the documents you chose when you built it, so the Document Selector is hidden. To count the words in different documents, change the query's documents in the [Query Builder](/guide/querying).

Each query becomes its own column in the results table, so you can compare the queries word by word. The `All` column counts the results of all the queries together, and results that overlap are only counted once. In the `Bar Chart` and `Word Cloud`, click a query in the list to see its own most frequent words.

<figure>
     <img src="./images/WordFrequenciesQueryChart.png" alt="The results, with a column for each query.">
     <figcaption>The results, with a column for each query.</figcaption>
</figure>

The counts update when you change a query, or when your coding changes what it finds.

## Choosing which words to count

By default, Magnolia counts every word in the selected documents, except for common English words such as "the", "and" and "of". These are known as *stop words*: they appear so often that they would otherwise crowd out everything else.

You can change which words are counted using the two boxes above the results:

| Box | Use |
| --- | --- |
| `Count only these words` | Counts only the words listed here, including any stop words. Leave it empty to count every word. While there are words in it, `Leave out these words` is greyed out, because it no longer applies. |
| `Leave out these words` | Ignores the words listed here. It starts with the list of stop words, which you can edit. |

Separate the words in either box with commas.

<figure>
     <img src="./images/WordFrequenciesWords.png" alt="The Count only these words and Leave out these words boxes.">
     <figcaption>The Count only these words and Leave out these words boxes.</figcaption>
</figure>

::: tip
If your documents are full of a word that tells you nothing new (such as "interviewer" in interview transcripts), add it to `Leave out these words` to see what else is going on.
:::

## Reading the results

The buttons beside `Results` change how the results are shown:

| View | Shows |
| --- | --- |
| `Table` | How many times each word appears: in all of your documents together (`All`), and in each document |
| `Bar Chart` | A bar for each word, for one document or group at a time, most frequent first |
| `Word Cloud` | Each word sized by how often it appears, for one document or group at a time |

Use the `Show` box to choose how many words appear in every view (between 5 and 200). The number beside it shows how many different words were counted in total.

If you have used [Grouped by](/guide/grouping), the table has a column for each group instead of each document, so you can compare how often each group uses a word.

<figure>
     <img src="./images/WordFrequenciesTable.png" alt="The word table, grouped by tag.">
     <figcaption>The Table view, grouped by the Student type tag category.</figcaption>
</figure>

<figure>
     <img src="./images/WordFrequenciesBar.png" alt="The Word Frequencies bar chart.">
     <figcaption>The Bar Chart view.</figcaption>
</figure>

<figure>
     <img src="./images/WordFrequenciesCloud.png" alt="The word cloud.">
     <figcaption>The Word Cloud view.</figcaption>
</figure>

**To choose what the Bar Chart or Word Cloud shows:**

1. Click a document or group in the list on the left to see its own most frequent words; or,

2. Click `All`, at the top of the list, to see all of your documents together.

<figure>
     <img src="./images/WordFrequenciesGrouped.png" alt="The bar chart of one group.">
     <figcaption>The words used most by international students.</figcaption>
</figure>

## Exploring the results

Click a word's number in the table, or a word in the charts, to search for it. The places the word appears are shown in the Query Results pane. A number in the `All` column finds the word in all of your documents, while a number in another column only finds it in that document or group. In the charts, the search only looks in the document or group you have chosen in the list.

When you are counting coded passages or query results, the search only looks inside those passages or results.

::: tip
To see which words go *together*, rather than which words are common, use [Word Combinations](/guide/wordcombinations).
:::

## Saving and exporting

You can save the analysis by clicking `Save Analysis`. It appears in the Saved Analyses Panel. If you make changes later, click `Update Analysis` to save them.

You can export the table as a spreadsheet by clicking `Export CSV`, and the Bar Chart or Word Cloud as an image by clicking `Export SVG`.

You can also add the analysis to a [Report](/guide/reports) by dragging it from the Saved Analyses Panel into the report. The report can include the table, the bar chart and the word cloud (see [Analysis options](/guide/reports#analysis-options)).
