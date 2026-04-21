/*

Copyright 2010, Google Inc.
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

    * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
    * Neither the name of Google Inc. nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

*/

var RowGroupHighlighter = {};

/*
 * Pure function: given an array of row objects, the cellIndex of the sort
 * column, and the browsing mode, returns a Map from row.i to 'odd'/'even'.
 * Groups of consecutive rows sharing the same sort-column value receive the
 * same parity; parity flips at each group boundary.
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
 * Cell renderer that modifies each row's odd/even class to reflect sort
 * groupings.  It is registered before all other renderers and always returns
 * undefined so normal cell rendering continues unaffected.
 *
 * Only fires when the cell being rendered belongs to the primary sort column,
 * so the side-effect runs exactly once per row per render pass.
 */
class RowGroupHighlighterRenderer {
  constructor() {
    this._cachedParities = null; // Map<row.i, 'odd'|'even'>
    this._cachedRows = null;     // reference to theProject.rowModel.rows at cache time
    this._cachedSortColumn = null;
  }

  render(rowIndex, cellIndex, _cell, cellUI) {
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

    // Only act on the sort column so we fire once per row, not once per cell.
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
  module.exports = { computeRowParities: RowGroupHighlighter._computeRowParities };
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
