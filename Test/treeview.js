/**
 * WinTree - A lightweight, reusable Windows-style TreeView component.
 */
export class WinTree {
  /**
   * @param {HTMLElement|string} container - DOM element or CSS selector
   * @param {Object} options
   * @param {Array} options.data - Hierarchical node array
   * @param {boolean} [options.showLines=true] - Show dotted hierarchy lines
   * @param {Function} [options.onSelect] - Callback when a node is selected
   * @param {Function} [options.onToggle] - Callback when a node is expanded/collapsed
   */
  constructor(container, options = {}) {
    this.container = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!this.container) {
      throw new Error('WinTree: Container element not found.');
    }

    this.options = {
      data: [],
      showLines: true,
      onSelect: null,
      onToggle: null,
      ...options
    };

    this.selectedId = null;
    this.nodeMap = new Map();

    this._init();
  }

  _init() {
    this.container.classList.add('win-tree');
    this.container.setAttribute('role', 'tree');
    if (!this.container.hasAttribute('tabindex')) {
      this.container.setAttribute('tabindex', '0');
    }

    this._bindEvents();
    this.setData(this.options.data);
  }

  /**
   * Replace tree data and re-render
   */
  setData(data) {
    this.options.data = data || [];
    this.nodeMap.clear();
    this.container.innerHTML = '';

    if (this.options.data.length > 0) {
      const rootUl = this._buildList(this.options.data);
      this.container.appendChild(rootUl);
    }
  }

  _buildList(nodes) {
    const ul = document.createElement('ul');
    ul.setAttribute('role', 'group');

    nodes.forEach((node) => {
      const hasChildren = Array.isArray(node.children) && node.children.length > 0;
      const isExpanded = Boolean(node.expanded);

      const li = document.createElement('li');
      li.className = 'win-tree-item';
      li.setAttribute('role', 'treeitem');
      li.dataset.id = node.id;
      li.setAttribute('aria-selected', node.id === this.selectedId ? 'true' : 'false');

      if (hasChildren) {
        li.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
      }

      // Row wrapper
      const row = document.createElement('div');
      row.className = 'win-tree-row';

      // [+] / [-] Toggle or Spacer
      if (hasChildren) {
        const toggle = document.createElement('span');
        toggle.className = 'win-tree-toggle';
        toggle.textContent = isExpanded ? '−' : '+';
        toggle.setAttribute('aria-hidden', 'true');
        row.appendChild(toggle);
      } else {
        const spacer = document.createElement('span');
        spacer.className = 'win-tree-spacer';
        row.appendChild(spacer);
      }

      // Icon + Label Content
      const content = document.createElement('span');
      content.className = 'win-tree-content';

      const iconSpan = document.createElement('span');
      iconSpan.className = 'win-tree-icon';
      iconSpan.textContent = node.icon ?? (hasChildren ? (isExpanded ? '📂' : '📁') : '📄');
      content.appendChild(iconSpan);

      const labelSpan = document.createElement('span');
      labelSpan.className = 'win-tree-label';
      labelSpan.textContent = node.label;
      content.appendChild(labelSpan);

      row.appendChild(content);
      li.appendChild(row);

      // Store reference for quick lookups
      this.nodeMap.set(String(node.id), { data: node, el: li, iconEl: iconSpan });

      // Recursively build children
      if (hasChildren) {
        li.appendChild(this._buildList(node.children));
      }

      ul.appendChild(li);
    });

    return ul;
  }

  _bindEvents() {
    // Delegated Click Handling
    this.container.addEventListener('click', (e) => {
      const toggle = e.target.closest('.win-tree-toggle');
      const content = e.target.closest('.win-tree-content');
      const item = e.target.closest('.win-tree-item');

      if (!item) return;
      const id = item.dataset.id;

      if (toggle) {
        e.stopPropagation();
        this.toggleNode(id);
      } else if (content) {
        this.selectNode(id);
      }
    });

    // Double-click label to expand/collapse (classic Windows behavior)
    this.container.addEventListener('dblclick', (e) => {
      const content = e.target.closest('.win-tree-content');
      const item = e.target.closest('.win-tree-item');
      if (content && item && item.hasAttribute('aria-expanded')) {
        this.toggleNode(item.dataset.id);
      }
    });

    // Keyboard Navigation
    this.container.addEventListener('keydown', (e) => {
      const visibleItems = this._getVisibleItems();
      if (!visibleItems.length) return;

      const currentIndex = visibleItems.findIndex(
        (el) => el.dataset.id === String(this.selectedId)
      );
      const currentItem = visibleItems[currentIndex];

      switch (e.key) {
        case 'ArrowDown': {
          e.preventDefault();
          const next = visibleItems[Math.min(currentIndex + 1, visibleItems.length - 1)] || visibleItems[0];
          this.selectNode(next.dataset.id);
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          const prev = visibleItems[Math.max(currentIndex - 1, 0)] || visibleItems[0];
          this.selectNode(prev.dataset.id);
          break;
        }
        case 'ArrowRight': {
          if (!currentItem) return;
          e.preventDefault();
          const expanded = currentItem.getAttribute('aria-expanded');
          if (expanded === 'false') {
            this.expandNode(currentItem.dataset.id);
          } else if (expanded === 'true') {
            const firstChild = currentItem.querySelector(':scope > ul > .win-tree-item');
            if (firstChild) this.selectNode(firstChild.dataset.id);
          }
          break;
        }
        case 'ArrowLeft': {
          if (!currentItem) return;
          e.preventDefault();
          const expanded = currentItem.getAttribute('aria-expanded');
          if (expanded === 'true') {
            this.collapseNode(currentItem.dataset.id);
          } else {
            const parentItem = currentItem.parentElement?.closest('.win-tree-item');
            if (parentItem) this.selectNode(parentItem.dataset.id);
          }
          break;
        }
        case 'Home': {
          e.preventDefault();
          this.selectNode(visibleItems[0].dataset.id);
          break;
        }
        case 'End': {
          e.preventDefault();
          this.selectNode(visibleItems[visibleItems.length - 1].dataset.id);
          break;
        }
      }
    });
  }

  _getVisibleItems() {
    return Array.from(this.container.querySelectorAll('.win-tree-item')).filter(
      (el) => el.offsetParent !== null
    );
  }

  /* ========================================================================
     Public API
     ======================================================================== */

  selectNode(id) {
    const strId = String(id);
    const entry = this.nodeMap.get(strId);
    if (!entry) return;

    // Deselect previous
    if (this.selectedId !== null) {
      const prev = this.nodeMap.get(String(this.selectedId));
      if (prev) prev.el.setAttribute('aria-selected', 'false');
    }

    this.selectedId = strId;
    entry.el.setAttribute('aria-selected', 'true');
    entry.el.querySelector('.win-tree-row').scrollIntoView({ block: 'nearest' });

    if (typeof this.options.onSelect === 'function') {
      this.options.onSelect(entry.data);
    }

    this.container.dispatchEvent(
      new CustomEvent('tree:select', { detail: { node: entry.data } })
    );
  }

  toggleNode(id) {
    const entry = this.nodeMap.get(String(id));
    if (!entry || !entry.el.hasAttribute('aria-expanded')) return;

    const isExpanded = entry.el.getAttribute('aria-expanded') === 'true';
    isExpanded ? this.collapseNode(id) : this.expandNode(id);
  }

  expandNode(id) {
    const entry = this.nodeMap.get(String(id));
    if (!entry || !entry.el.hasAttribute('aria-expanded')) return;

    entry.el.setAttribute('aria-expanded', 'true');
    const toggle = entry.el.querySelector(':scope > .win-tree-row > .win-tree-toggle');
    if (toggle) toggle.textContent = '−';

    if (!entry.data.icon) {
      entry.iconEl.textContent = '📂';
    }

    if (typeof this.options.onToggle === 'function') {
      this.options.onToggle(entry.data, true);
    }
  }

  collapseNode(id) {
    const entry = this.nodeMap.get(String(id));
    if (!entry || !entry.el.hasAttribute('aria-expanded')) return;

    entry.el.setAttribute('aria-expanded', 'false');
    const toggle = entry.el.querySelector(':scope > .win-tree-row > .win-tree-toggle');
    if (toggle) toggle.textContent = '+';

    if (!entry.data.icon) {
      entry.iconEl.textContent = '📁';
    }

    if (typeof this.options.onToggle === 'function') {
      this.options.onToggle(entry.data, false);
    }
  }

  expandAll() {
    this.nodeMap.forEach((_, id) => this.expandNode(id));
  }

  collapseAll() {
    this.nodeMap.forEach((_, id) => this.collapseNode(id));
  }
}

