// Single source of truth for Spend Less's keyboard shortcuts.
// Loaded by the browser for both key handling and the shortcuts sheet.
// Keep platform wording in `mac`/`other`.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SpendLessShortcuts = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var groups = [
    {
      title: 'Navigation',
      items: [
        {
          id: 'search',
          mac: '⌘ K',
          other: 'Ctrl K',
          action: 'Search expenses',
          match: { key: 'k', mod: true, allowInField: true },
        },
        {
          id: 'shortcuts',
          mac: '?',
          other: '?',
          action: 'Open keyboard shortcuts',
          match: { key: '?', mod: false },
        },
        {
          id: 'escape',
          mac: 'Esc',
          other: 'Esc',
          action: 'Close modal, sheet or dialog',
          match: { key: 'Escape', mod: false, allowInField: true },
        },
      ],
    },
    {
      title: 'Expenses',
      items: [
        {
          id: 'new-expense',
          mac: 'N',
          other: 'N',
          action: 'Add expense',
          match: { key: 'n', mod: false },
        },
      ],
    },
    {
      title: 'Editor',
      items: [
        {
          id: 'save',
          mac: '⌘ Enter',
          other: 'Ctrl Enter',
          action: 'Save the open modal or form',
          match: { context: 'modal' },
        },
      ],
    },
  ];

  return { groups: groups };
});
