const { computeRowParities } = require('../module/scripts/row-group-highlighter');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRows(values) {
  return values.map((v, i) => ({ i, cells: [{ v }] }));
}

// Build a row array for record-based tests.  `groups` is an array of arrays;
// each inner array represents one record, with the first element being the
// value in cell 0 for the first (anchor) row and subsequent elements being the
// values for continuation rows.
function makeRecordRows(groups) {
  const rows = [];
  let j = 0;
  for (const group of groups) {
    group.forEach((v, c) => {
      const row = { i: rows.length, cells: [{ v }] };
      if (c === 0) row.j = j++;
      rows.push(row);
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Row-based mode
// ---------------------------------------------------------------------------

describe('computeRowParities — row-based mode', () => {
  test('returns an empty array when there are no rows', () => {
    expect(computeRowParities([], 0, 'row-based')).toEqual([]);
  });

  test('returns an empty array for a null/undefined rows argument', () => {
    expect(computeRowParities(null, 0, 'row-based')).toEqual([]);
    expect(computeRowParities(undefined, 0, 'row-based')).toEqual([]);
  });

  test('a single row is odd', () => {
    expect(computeRowParities(makeRows(['a']), 0, 'row-based')).toEqual(['odd']);
  });

  test('two rows with the same value are both odd', () => {
    expect(computeRowParities(makeRows(['a', 'a']), 0, 'row-based'))
      .toEqual(['odd', 'odd']);
  });

  test('two rows with different values are odd then even', () => {
    expect(computeRowParities(makeRows(['a', 'b']), 0, 'row-based'))
      .toEqual(['odd', 'even']);
  });

  test('three distinct groups alternate odd / even / odd', () => {
    expect(computeRowParities(makeRows(['a', 'b', 'c']), 0, 'row-based'))
      .toEqual(['odd', 'even', 'odd']);
  });

  test('four distinct groups alternate odd / even / odd / even', () => {
    expect(computeRowParities(makeRows(['a', 'b', 'c', 'd']), 0, 'row-based'))
      .toEqual(['odd', 'even', 'odd', 'even']);
  });

  test('sort-column grouping: ball/ball/basket → odd/odd/even', () => {
    const rows = makeRows(['ball', 'ball', 'basket']);
    expect(computeRowParities(rows, 0, 'row-based'))
      .toEqual(['odd', 'odd', 'even']);
  });

  test('three groups with multiple rows each', () => {
    const rows = makeRows(['a', 'a', 'b', 'b', 'c', 'c']);
    expect(computeRowParities(rows, 0, 'row-based'))
      .toEqual(['odd', 'odd', 'even', 'even', 'odd', 'odd']);
  });

  test('uses the specified cellIndex, not always index 0', () => {
    const rows = [
      { i: 0, cells: [{ v: 'x' }, { v: 'group1' }] },
      { i: 1, cells: [{ v: 'y' }, { v: 'group1' }] },
      { i: 2, cells: [{ v: 'z' }, { v: 'group2' }] },
    ];
    expect(computeRowParities(rows, 1, 'row-based'))
      .toEqual(['odd', 'odd', 'even']);
  });

  test('numeric values are grouped correctly', () => {
    const rows = makeRows([1, 1, 2, 2]);
    expect(computeRowParities(rows, 0, 'row-based'))
      .toEqual(['odd', 'odd', 'even', 'even']);
  });

  test('null cell objects are grouped together as a single group', () => {
    const rows = [
      { i: 0, cells: [null] },
      { i: 1, cells: [null] },
      { i: 2, cells: [{ v: 'a' }] },
    ];
    expect(computeRowParities(rows, 0, 'row-based'))
      .toEqual(['odd', 'odd', 'even']);
  });

  test('cells with null value are grouped together', () => {
    const rows = makeRows([null, null, 'a']);
    expect(computeRowParities(rows, 0, 'row-based'))
      .toEqual(['odd', 'odd', 'even']);
  });

  test('null values and non-null values form distinct groups', () => {
    const rows = makeRows(['a', null, null]);
    expect(computeRowParities(rows, 0, 'row-based'))
      .toEqual(['odd', 'even', 'even']);
  });
});

// ---------------------------------------------------------------------------
// Record-based mode
// ---------------------------------------------------------------------------

describe('computeRowParities — record-based mode', () => {
  test('single-row records behave the same as row-based', () => {
    const rows = makeRecordRows([['a'], ['a'], ['b']]);
    expect(computeRowParities(rows, 0, 'record-based'))
      .toEqual(['odd', 'odd', 'even']);
  });

  test('continuation rows inherit the parity of their record', () => {
    // Record 1: 'ball' + null continuation → both odd
    // Record 2: 'basket' + null continuation → both even
    const rows = makeRecordRows([['ball', null], ['basket', null]]);
    expect(computeRowParities(rows, 0, 'record-based'))
      .toEqual(['odd', 'odd', 'even', 'even']);
  });

  test('two records with same value both get odd', () => {
    const rows = makeRecordRows([['a', null], ['a', null]]);
    expect(computeRowParities(rows, 0, 'record-based'))
      .toEqual(['odd', 'odd', 'odd', 'odd']);
  });

  test('three records with distinct values alternate odd / even / odd', () => {
    const rows = makeRecordRows([['a', null], ['b', null], ['c', null]]);
    expect(computeRowParities(rows, 0, 'record-based'))
      .toEqual(['odd', 'odd', 'even', 'even', 'odd', 'odd']);
  });

  test('continuation rows never trigger a group boundary themselves', () => {
    // Even if the continuation rows carry different values in the sort column,
    // the group boundary is only evaluated at the start of each record.
    const rows = [
      { i: 0, j: 0, cells: [{ v: 'a' }] },
      { i: 1,       cells: [{ v: 'z' }] }, // continuation — 'z' must not trigger a new group
      { i: 2, j: 1, cells: [{ v: 'b' }] },
    ];
    expect(computeRowParities(rows, 0, 'record-based'))
      .toEqual(['odd', 'odd', 'even']);
  });
});
