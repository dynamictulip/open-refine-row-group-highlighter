OpenRefine Row Group Highlighter
=================================

An [OpenRefine](https://openrefine.org/docs) extension that changes how row background colours alternate when a sort is active.

By default, OpenRefine alternates the `odd`/`even` row classes on every individual row. With this extension active, the alternation happens at **sort-group boundaries** instead — all rows sharing the same value in the primary sort column receive the same background colour, making it easy to see which rows belong together.

Example
-------

Given this data sorted by **item**:

| row   | id | item   |
| ----- | -- | ------ |
| odd   | 1  | ball   |
| odd   | 3  | ball   |
| even  | 2  | basket |
| odd   | 4  | ring   |

Without the extension, each row would alternate individually regardless of value.

Installation
------------

Copy the `module/` directory into your OpenRefine workspace extensions folder and restart OpenRefine:

```bash
cp -r module ~/Library/Application\ Support/OpenRefine/extensions/row-group-highlighter
```

On Linux the workspace is typically `~/.local/share/OpenRefine`.

To update after making changes:

```bash
cp -r module/. ~/Library/Application\ Support/OpenRefine/extensions/row-group-highlighter/
```

Development
-----------

The extension is pure client-side JavaScript — no Java compilation needed.

Run the unit tests with:

```bash
npm install
npm test
```

How it works
------------

The extension registers a [`CellRendererRegistry`](https://openrefine.org/docs/technical-reference/writing-extensions#cell-renderers) renderer (the documented OpenRefine extension point for customising cell display). The renderer fires before all others and returns nothing, so normal cell rendering is unaffected. When the cell being rendered belongs to the primary sort column, the renderer computes group parities for all visible rows and updates the `<tr>` element's `odd`/`even` class accordingly.

When no sort is active the extension does nothing and OpenRefine's default row alternation applies.

See the [extension development guide](https://openrefine.org/docs/technical-reference/writing-extensions) for more on how OpenRefine extensions work.
