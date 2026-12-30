# Document Selector

The Document Selector is a function common to the query tool and several analysis tools. It allows you to select which documents your query or analysis applies to. In each tool, it is the `From these documents` section.

## Default state
By default, the Document Selector is collapsed and targets all documents in your project. Its heading shows what it targets, so you can check without opening it: for example, `All 9 documents`, or `4 of 9 documents · 2 questions` once you have narrowed it down.
<figure>
     <img src="./images/DocumentSelectorCollapsed.png" alt="The Document Selector in its default state.">
     <figcaption>The Document Selector in its default state.</figcaption>
</figure>

## Inputs
You can select which documents your query or analysis applies to by:
- Documents
- Tags
- Document types (video, audio, image, document, survey)
- Folder
- [Location](#locations)

## Dragging documents onto the canvas
You can drag documents directly from the Document Browser onto the Document Selector.

**To select documents by dragging them:**

1. Drag a document, or several, onto an empty space on the canvas. They appear in a new `Documents` node box;
2. Drag any others onto the same box to add them to it; and,
3. Connect the box to the Result node box.

To take a document out of the box, click the `×` beside it. If the box holds more than it can show, right-click it to see everything inside.

You can also drag in an entire [notebook](/guide/notes). The notebook is listed with its notes beneath it. You can remove notes one at a time, or remove the notebook to take out all of its notes at once.

<figure>
     <img src="./images/DocumentSelectorNotebook.png" alt="A notebook and its notes in a Documents node box.">
     <figcaption>Selecting the notes in the Field Notes notebook.</figcaption>
</figure>

::: tip
The box contains the notes that were in the notebook when you dragged it in. If you want your selection to include notes you write later, use a `Folder` node box and choose the notebook instead.
:::

## Tags with dates
A tag node can select documents by a range of dates, such as every interview from March to April 2025. When you choose a date category, the node offers `Is`, `Between` and `Not Between`.

**To select documents between two dates:**

1. Add a `Tag` node and choose a date category;
2. Click `Between`, or `Not Between` to leave those dates out; and,
3. Type each date in the `DD`, `MM` and `YYYY` boxes; or,
4. Pick a date already used in that category from the menu beside each date.

<figure>
     <img src="./images/DocumentSelectorDates.png" alt="Selecting documents dated between 1 March and April 2025.">
     <figcaption>Selecting documents dated between 1 March and the end of April 2025.</figcaption>
</figure>

You can leave out the day, or the day and the month. A year on its own covers the whole year, so `Between` 2024 and 2025 runs to the end of 2025. Leave one date empty to select everything from, or up to, the other date.

Dates are listed newest first.

::: tip
If a date is not a real date, such as 31/02/2025, its boxes turn red.
:::

## Locations
A `Location` node selects documents by their [location](/guide/locations). It offers four ways of choosing:

| Choice | Selects |
| --- | --- |
| Inside | Documents whose location is inside a place, such as a city, region or country. A document whose location is itself a region is selected if any part of it lies inside. |
| Within a distance of | Documents whose location is inside a place, or within a number of kilometres of its edge. For a single point, such as an address, the distance is measured from the point. |
| Has a location | Every document with a location. |
| Has no location | Every document without one. Surveys are never included, as they cannot have a location. |

**To select documents inside a place:**

1. Add a `Location` node;

2. Type a place in its search box and press `Enter`, or click the magnifying glass; and,

3. Click the place you want. A small map shows the place, so you can check that it is the right one.

<figure>
     <img src="./images/DocumentSelectorLocation.png" alt="Selecting documents inside Queensland.">
     <figcaption>Selecting documents inside Queensland.</figcaption>
</figure>

**To select documents within a distance of a place:**

1. Choose `Within a distance of` in the node's menu;

2. Search for the place and click it; and,

3. Type the distance in kilometres in the `Distance` box. The map shades in red the area within that distance outside the place's edge.

<figure>
     <img src="./images/DocumentSelectorLocationWithin.png" alt="Selecting documents within 30 km of Brisbane.">
     <figcaption>Selecting documents within 30 km of Brisbane.</figcaption>
</figure>

::: tip
Searching for a place needs an internet connection, but a `Location` node you have already set up keeps working without one.
:::

## Operators
You can add logical operators into your document selection to refine it. Magnolia uses these logical operators:

| Operator | Output |
| --- | --- |
| Union | Selects documents from Input 1 and Input 2 |
| Intersect | Selects documents where both Input 1 and Input 2 are met | 
| Subtract | Selects documents where Input 1 is met but Input 2 is not met | 

::: tip
You can use the output of any logical operator as the input to another logical operator.
:::

<figure>
     <img src="./images/DocumentSelectorCompleted.png" alt="The Document Selector with a completed selection.">
     <figcaption>The Document Selector with a completed selection, targeting "all books by Richard Flanagan".</figcaption>
</figure>

## Selected documents list
For convenience, the Document Selector shows you which documents your selection targets.

::: tip
Remember to connect your selection to the Result node box.
:::

## Survey questions and respondents
If your selection includes a survey, you can limit it to some of the survey's questions or respondents. Think of it as choosing which columns and rows of the survey's spreadsheet to read.

Each survey in the Selected Documents list shows two lines beneath its name: `All questions` and `All respondents`.

**To choose questions or respondents:**

1. Click `All questions` or `All respondents` beneath the survey's name.

2. Tick the questions or respondents you want to include. Use `Select All` and `Deselect All` to tick or clear them all at once; and,

3. Click outside the list to close it. The line now shows how many you have chosen, for example `2 of 14 questions`.

<figure>
     <img src="./images/DocumentSelectorSurvey.png" alt="Choosing two of a survey’s questions.">
     <figcaption>Choosing two of a survey’s questions.</figcaption>
</figure>

**To choose questions or respondents by dragging them:**

1. Drag a question or respondent from the Document Browser onto an empty space on the canvas. It appears in a new `Documents` node box, beneath the name of its survey;
2. Drag any others onto the same box; and,
3. Connect the box to the Result node box.

<figure>
     <img src="./images/DocumentSelectorSurveyBox.png" alt="Two questions and a respondent in a Documents node box.">
     <figcaption>Selecting one respondent’s answers to two questions.</figcaption>
</figure>

If you choose both questions and respondents, your selection contains those respondents' answers to those questions. If you choose only questions, it contains every respondent's answers to them.

The choices only apply to that survey. Other documents in your selection are not affected.

::: tip
If you deselect every question or respondent, the line shows `No questions` or `No respondents`, and nothing from that survey is included. To leave a survey out entirely, it is clearer to remove it from your selection.
:::
