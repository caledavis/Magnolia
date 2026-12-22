# Coding your data

Coding is the heart of qualitative analysis: you mark passages of your data and
attach a label—a *code*—to them. Think of it as having an infinite supply of
highlighters, where you can name them anything you want. Your desk is not big enough for that, but with Magnolia, it doesn't need to be because coding is done digitally.

## Creating codes

1. Press `+` in the Code Browser, or hit `⌘ + N` .

2. In the popup, enter the name of the code. You can also select a colour, give it a description, or assign a hotkey.

   <figure>
     <img src="./images/NewCodePopup.png" alt="The new code popup">
     <figcaption>The new code popup.</figcaption>
   </figure>

3. After clicking `Create`, your code appears in the Code Browser. You can create as many codes as you want.

   <figure>
     <img src="./images/CodeBrowser.png" alt="The code browser">
     <figcaption>The code browser.</figcaption>
   </figure>

## Organising codes

As your coding develops, you will want to group related codes together. A code can sit under another code as a *subcode*; think of the codes above it as headings, and its subcodes as the more specific ideas that belong under them.

**To make a code a subcode of another code:**

1. Drag the code onto the code you want it to sit under. The code you are dropping onto is highlighted in blue.

   <figure>
     <img src="./images/CodeNestDrag.png" alt="Dragging a code onto another code">
     <figcaption>Dragging International Student Experience onto Belonging & Connection.</figcaption>
   </figure>

2. Let go. The code now appears beneath the other code, along with any subcodes of its own.

   <figure>
     <img src="./images/CodeNested.png" alt="A code nested under another code">
     <figcaption>International Student Experience is now a subcode of Belonging & Connection.</figcaption>
   </figure>

You can also right-click a code and choose `Add Child Code` to create a new subcode beneath it.

**To change the order of your codes:**

1. Drag a code to the top or bottom edge of another code. A line shows where it will go.

This is your *manual order*. You can also have Magnolia [sort your codes](#sorting-codes) for you.

**To move a subcode back to the top level:**

1. Right-click the subcode and choose `Move to Top Level`; or,
2. Drag it onto an empty space in the Code Browser.

::: tip
You can select several codes with `⌘`-click or `⇧`-click and drag them together.
:::

## Sorting codes

The sort button at the top of the Code Browser allows you to list your codes in a different order, such as when you are looking for a code in a long list, or want to see which codes you have used the most.

**To sort your codes:**

1. Click the sort button (the two arrows) at the top of the Code Browser.

2. Choose an order. The current order has a tick beside it.

   <figure>
     <img src="./images/CodeSortMenu.png" alt="The sort menu of the Code Browser">
     <figcaption>Codes sorted by code frequency.</figcaption>
   </figure>

| Order | What it does |
|---|---|
| `Manual Order` | Lists your codes in the order you have dragged them into. This is the default. |
| `Alphabetical` | Lists your codes from A to Z. |
| `Reverse Alphabetical` | Lists your codes from Z to A. |
| `Code Frequency` | Lists the codes you have used the most first, going by the number beside each code. |

Subcodes always stay under their parent code, and are sorted among themselves. The number beside a parent code does not include its subcodes, so a parent code with few coded segments of its own can appear low in the list, even if its subcodes are used often.

While your codes are sorted, the sort button is filled in. Sorting only changes how your codes are listed: choose `Manual Order` at any time to return to your own order.

::: info
While your codes are sorted, dragging a code to the edge of another code at the same level does nothing. Choose `Manual Order` first if you would like to rearrange them. You can still drag a code onto another code to make it a subcode, or to merge them.
:::

**To sort the subcodes of one code:**

1. Right-click the parent code and point to `Sort`; and,

2. Choose an order.

   <figure>
     <img src="./images/CodeSortSubcodes.png" alt="The Sort menu for one code">
     <figcaption>Sorting only the subcodes of Financial Pressure.</figcaption>
   </figure>

Only the codes directly beneath that code are sorted. If you then choose an order with the button at the top of the Code Browser, it applies to all of your codes again.

## Changing the colour of codes

**To change the colour of a code:**

1. Right-click the code and choose `Edit Code`; and,

2. Click the coloured circle beside the code's name, and choose a colour.

You can also give all of a code's subcodes a lighter shade of its own colour, so that you can see at a glance which codes belong together.

**To recolour the subcodes of a code:**

1. Right-click the parent code and choose `Recolour Child Codes`.

   <figure>
     <img src="./images/CodeRecolourMenu.png" alt="Recolour Child Codes in the contextual menu">
     <figcaption>The subcodes of Financial Pressure each have a colour of their own.</figcaption>
   </figure>

2. The subcodes take a lighter shade of the parent code's colour. If they have subcodes of their own, those are lighter again.

   <figure>
     <img src="./images/CodeRecoloured.png" alt="Subcodes in a lighter shade of their parent code">
     <figcaption>The subcodes of Financial Pressure, recoloured.</figcaption>
   </figure>

::: info
If you change the colour of the parent code later, its subcodes keep the colours they have. Choose `Recolour Child Codes` again to update them. Changed your mind? Press `⌘ + Z` to bring back their previous colours.
:::

## Merging codes

Sometimes you will find that two codes describe the same thing. Merging them combines them into one: everything coded with the first code is recoded with the second, and the first code is removed.

**To merge one code into another:**

1. Drag the code you want to merge over the code you want to keep. A `Merge` box appears beside it.

2. Drop the code on the `Merge` box, which turns red.

   <figure>
     <img src="./images/CodeMergeDrag.png" alt="The Merge box">
     <figcaption>Dropping a code on the Merge box beside Belonging & Connection.</figcaption>
   </figure>

3. Confirm by clicking `Merge`. If the code you are merging has subcodes, choose what happens to them first:

   | Option | What it does |
   |---|---|
   | `Move Subcodes` | The subcodes move under the code you are keeping, and keep their own coded segments. |
   | `Merge Subcodes` | The subcodes are merged in too: their coded segments are recoded with the code you are keeping, and the subcodes are removed. |

   <figure>
     <img src="./images/MergeCodesDialog.png" alt="The Merge Codes popup">
     <figcaption>Merging a code that has subcodes.</figcaption>
   </figure>

::: info
If a passage was coded with both codes, it keeps a single coding after the merge. Changed your mind? Press `⌘ + Z` to undo the merge.
:::

## Coding text

1. Select the text you wish to code in the Viewer. Then:
   1. Drag the code from the Code Browser to the Viewer; or,
   2. Click the button on the end of the selection, or right-click the selection, and choose the code under `Apply Code`; or,
   3. Press the hotkey assigned to the code.

   <figure>
     <img src="./images/SelectionMenuButton.png" alt="The button on the end of a selection">
     <figcaption>The button on the end of a selection.</figcaption>
   </figure>

2. Your code is assigned to the selection.

   <figure>
     <img src="./images/CodedText.png" alt="Coded text">
     <figcaption>Coded text.</figcaption>
   </figure>

3. You can continue to assign codes without having to reselect the text. They will be applied to the previous selection.

## Coding images

1. Click and drag on the image to create a selection. Then:
   1. Drag the code from the Code Browser to the Viewer; or,
   2. Click the button at the bottom-right corner of the selection, or right-click the selection, and choose the code under `Apply Code`; or,
   3. Press the hotkey assigned to the code.

2. Your code is assigned to the selection.

   <figure>
     <img src="./images/CodedImage.png" alt="Coded image">
     <figcaption>A coded image.</figcaption>
   </figure>

3. You can continue to assign codes without having to reselect the selection. They will be applied to the previous selection.

## Coding PDFs with both text and images

1. You can switch between text selection and box selection using the toolbar in the Viewer.

   <figure>
     <img src="./images/PDFSelector.png" alt="The PDF toolbar">
     <figcaption>The PDF toolbar.</figcaption>
   </figure>

   <figure>
     <img src="./images/CodedPDF.png" alt="A coded PDF">
     <figcaption>A PDF containing coded text and images.</figcaption>
   </figure>

::: tip
Knowing how to code text, images, and documents with text an images is all you need to know to apply codes. Every other document type works on the same principles: transcripts and surveys, for example, are just text documents in disguise.
:::
