var RowGroupHighlighter = {};

/*
 * Pure function: given an array of row objects, the cellIndex of the sort
 * column, and the browsing mode, returns an array of 'odd'/'even' strings —
 * one per row.  Groups of consecutive rows sharing the same sort-column value
 * receive the same parity; parity flips at each group boundary.
 *
 * In record-based mode, continuation rows (those without a 'j' property)
 * inherit the parity of the first row of their record rather than being
 * treated as a new potential boundary.
 */
RowGroupHighlighter._computeRowParities = function(rows, cellIndex, mode) {
  var parities = [];
  if (!rows || rows.length === 0) {
    return parities;
  }

  var hasGroup = false;
  var groupKey = null;
  var isEven = false;
  var currentParity = 'odd';

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];

    // Continuation rows in a record inherit parity without checking value.
    if (mode === 'record-based' && i > 0 && !('j' in row)) {
      parities.push(currentParity);
      continue;
    }

    var cell = (row.cells && cellIndex < row.cells.length) ? row.cells[cellIndex] : null;
    var v = (cell !== null && cell !== undefined) ? cell.v : null;
    var key = JSON.stringify(v !== undefined ? v : null);

    if (!hasGroup) {
      hasGroup = true;
      isEven = false;
    } else if (key !== groupKey) {
      isEven = !isEven;
    }

    groupKey = key;
    currentParity = isEven ? 'even' : 'odd';
    parities.push(currentParity);
  }

  return parities;
};

/*
 * Pure function: given a column name and the current sort criteria array,
 * returns the display state for that column's sort button:
 *   icon   — the character to show (▲, ▼, or ⇅)
 *   title  — tooltip text
 *   active — true when this column is currently sorted
 *   action — descriptor for what clicking the button should do:
 *              { type: 'add', criterion: {...} }  or
 *              { type: 'remove', column: string }
 */
RowGroupHighlighter._sortButtonState = function(columnName, criteria) {
  var criterion = null;
  for (var i = 0; i < criteria.length; i++) {
    if (criteria[i].column === columnName) {
      criterion = criteria[i];
      break;
    }
  }

  if (!criterion) {
    return {
      icon: '\u21C5', // ⇅
      title: 'Sort by this column',
      active: false,
      action: {
        type: 'add',
        criterion: { column: columnName, valueType: 'string', errorPosition: 1, blankPosition: 2, reverse: false }
      }
    };
  }

  if (!criterion.reverse) {
    return {
      icon: '\u25B2', // ▲
      title: 'Sorted ascending \u2014 click for descending',
      active: true,
      action: { type: 'add', criterion: Object.assign({}, criterion, { reverse: true }) }
    };
  }

  return {
    icon: '\u25BC', // ▼
    title: 'Sorted descending \u2014 click to remove sort',
    active: true,
    action: { type: 'remove', column: columnName }
  };
};

/*
 * Cell renderer that:
 *   1. Modifies each row's odd/even class to reflect sort groupings.
 *   2. Adds a sort-direction indicator (▲/▼) to the active sort column header.
 *
 * It is registered before all other renderers and always returns undefined so
 * normal cell rendering continues unaffected.
 *
 * Row recolouring fires only when the cell being rendered belongs to the
 * primary sort column (once per row per render pass).
 *
 * The header indicator is maintained via a MutationObserver on the view's
 * container div, which fires after each full table re-render.
 */
class RowGroupHighlighterRenderer {
  constructor() {
    this._cachedParities = null; // Map<row.i, 'odd'|'even'>
    this._cachedRows = null;     // reference to theProject.rowModel.rows at cache time
    this._cachedSortColumn = null;
    this._headerObserver = null;
  }

  // Set up a MutationObserver on the view container so we can update the
  // column header icon after every re-render.  Called lazily on first render.
  _setupHeaderObserver(dataTableView) {
    if (this._headerObserver) return;
    var self = this;
    this._headerObserver = new MutationObserver(function() {
      self._updateSortIcon(dataTableView);
    });
    this._headerObserver.observe(dataTableView._div[0], { childList: true });
  }

  // Rebuild all column header sort buttons:
  //   - Active sort column: ▲ or ▼ (cycles asc → desc → none on click)
  //   - All other columns: ⇅ (triggers ascending sort on click)
  _updateSortIcon(dataTableView) {
    dataTableView._div.find('.row-group-sort-indicator').remove();

    var sorting = dataTableView._sorting;
    var criteria = (sorting && sorting.criteria) ? sorting.criteria : [];

    var columnHeaderUIs = dataTableView._columnHeaderUIs;
    if (!columnHeaderUIs) return;

    for (var i = 0; i < columnHeaderUIs.length; i++) {
      var headerUI = columnHeaderUIs[i];
      var columnName = headerUI._column.name;
      var state = RowGroupHighlighter._sortButtonState(columnName, criteria);
      var cssClass = 'row-group-sort-indicator' + (state.active ? ' row-group-sort-indicator--active' : '');
      var $btn = $('<button class="' + cssClass + '" title="' + state.title + '">' + state.icon + '</button>');

      (function($button, action) {
        $button.on('click', function() {
          if (action.type === 'add') {
            dataTableView._addSortingCriterion(action.criterion, true);
          } else {
            dataTableView._removeSortingCriterionOfColumn(action.column);
          }
        });
      })($btn, state.action);

      $btn.appendTo($(headerUI._td).find('.column-header-title'));
    }
  }

  render(rowIndex, cellIndex, _cell, cellUI) {
    // Always ensure the header observer is running, regardless of which cell
    // is being rendered, so the icon is maintained even if the sort column
    // itself is collapsed.
    this._setupHeaderObserver(cellUI._dataTableView);

    var sorting = cellUI._dataTableView._sorting;
    if (!sorting || !sorting.criteria || sorting.criteria.length === 0) {
      return;
    }

    var sortColumnName = sorting.criteria[0].column;
    var columns = theProject.columnModel.columns;
    var sortCellIndex = -1;
    for (var i = 0; i < columns.length; i++) {
      if (columns[i].name === sortColumnName) {
        sortCellIndex = columns[i].cellIndex;
        break;
      }
    }

    // Only recolour rows when rendering the sort column cell (once per row).
    if (cellIndex !== sortCellIndex) {
      return;
    }

    var rows = theProject.rowModel.rows;

    // Refresh the cache whenever the visible rows or sort column changes.
    if (rows !== this._cachedRows || sortColumnName !== this._cachedSortColumn) {
      var mode = theProject.rowModel.mode;
      var paritiesArray = RowGroupHighlighter._computeRowParities(rows, sortCellIndex, mode);
      var paritiesMap = new Map();
      for (var r = 0; r < rows.length; r++) {
        paritiesMap.set(rows[r].i, paritiesArray[r]);
      }
      this._cachedParities = paritiesMap;
      this._cachedRows = rows;
      this._cachedSortColumn = sortColumnName;
    }

    var parity = this._cachedParities.get(rowIndex);
    if (parity) {
      $(cellUI._td).closest('tr').removeClass('odd even').addClass(parity);
    }
    // Return nothing so the normal cell renderers continue.
  }
}

if (typeof module !== 'undefined') {
  // Node.js / test runner: export the pure logic only.
  module.exports = {
    computeRowParities: RowGroupHighlighter._computeRowParities,
    sortButtonState: RowGroupHighlighter._sortButtonState
  };
} else {
  // Register before 'null' so we run before any renderer that returns a value
  // and would otherwise break the renderer chain before we get a chance to run.
  $(function() {
    CellRendererRegistry.addRenderer(
      'row-group-highlighter',
      new RowGroupHighlighterRenderer(),
      'null'
    );
  });
}
