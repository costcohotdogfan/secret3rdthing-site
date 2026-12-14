// CalcPro 98 Spreadsheet Renderer.
// The spreadsheet IS the frustration meter: cells redden, notes clip and grow stranger,
// "WHO DECIDED THIS" appears, clerks get color-coded, and finally a quiet "Materials" tab appears:
// one soft chime (the score plays it) and a green blink on the tab itself, then a steady light.

import { formatMoney } from './engine.js';

export class SpreadsheetView {
  constructor(els, onSelectForm, onSelectTab, onOpenLetter = () => {}) {
    this.els = els;
    this.onSelectForm = onSelectForm;
    this.onSelectTab = onSelectTab;
    this.onOpenLetter = onOpenLetter;
    this.tabs = null;
  }

  render(state, engine) {
    const stage = engine.getStage();
    const isMaterials = state.activeTab === 'materials' && state.materialsUnlocked;

    // Tabs: Materials appears beside Forms when Act 1 ends. No modal, toast or banner; only the tab itself.
    this.renderTabs(state, engine);

    // One plain cell: how many times he has been turned away. A number, not a meter.
    if (this.els.statusRejections) {
      const cell = (engine.data.ledgerStatus && engine.data.ledgerStatus.rejectionsCell) || 'REJECTIONS={rejections}';
      this.els.statusRejections.textContent = cell.replace('{rejections}', String(state.rejections));
    }

    // Top toolbar summaries
    const heldList = [...state.stampsHeld].map((id) => engine.data.stamps[id]?.code || id);
    this.els.stampsSummary.textContent = `Stamps Held: ${heldList.length ? heldList.join(', ') : 'None'}`;
    this.els.feesSummary.textContent = `Fees Paid: ${formatMoney(state.totalPaid)}`;

    // Formula bar & status bar
    const totalRows = Math.max(2, state.rows.length + 1);
    if (isMaterials) {
      this.els.cellRef.textContent = 'A2';
      this.els.formulaInput.value = engine.data.materialsTab.formulaBar;
      this.els.statusLeft.textContent = 'Ready';
      this.els.statusPaid.textContent = `SUM=${formatMoney(state.totalPaid)}`;
      this.els.statusApprovals.textContent = 'APPROVALS=0';
      this.els.clerkKeyBar.classList.add('hidden');
      this.renderMaterialsTable(engine.data.materialsTab);
      return;
    }

    // The Mail sheet: what has come to the house. Same grid, different rows.
    if (state.activeTab === 'mail' && engine.data.mail) {
      const mail = engine.data.mail;
      this.els.cellRef.textContent = 'A2';
      this.els.formulaInput.value = `=COUNTIF(E2:E${Math.max(2, state.mail.length + 1)},"${(mail.status || {}).unread || 'UNOPENED'}")`;
      this.els.statusLeft.textContent = state.mail.length ? `${mail.heading || 'Mail'} · ${engine.unreadMail()} unopened` : (mail.emptyNote || '');
      this.els.statusPaid.textContent = `SUM=${formatMoney(state.totalPaid)}`;
      this.els.statusApprovals.textContent = state.accidentalApprovalFired ? 'APPROVALS=0 (1 MISTAKE)' : 'APPROVALS=0';
      this.els.clerkKeyBar.classList.add('hidden');
      this.renderMailTable(state, engine, mail);
      return;
    }

    const selIdx = Math.max(0, state.rows.findIndex((r) => r.formId === state.selectedFormId));
    this.els.cellRef.textContent = `A${selIdx + 2}`;
    this.els.formulaInput.value = stage.formulaHint.replace('{rows}', String(totalRows));
    this.els.statusLeft.textContent = stage.statusBarText
      .replace('{rejections}', String(state.rejections));
    this.els.statusPaid.textContent = `SUM=${formatMoney(state.totalPaid)}`;
    this.els.statusApprovals.textContent = state.accidentalApprovalFired ? 'APPROVALS=0 (1 MISTAKE)' : 'APPROVALS=0';

    // Stage class on table (drives red cells, borders, typography — no frustration bar!)
    this.els.table.className = `sheet-table sheet-stage-${stage.stage}`;

    // Clerk color-coding key at stage 3+
    if (stage.colorCodeClerks) {
      this.els.clerkKeyBar.classList.remove('hidden');
      this.els.clerkKeyBar.innerHTML = '<strong>Clerk Color Key:</strong> ' +
        Object.values(engine.data.offices)
          .map((o) => `<span class="clerk-swatch"><i style="background:${o.clerkColor}"></i>${o.clerk.split(' ')[0]} (${o.shortName})</span>`)
          .join('');
    } else {
      this.els.clerkKeyBar.classList.add('hidden');
    }

    this.renderFormsTable(state, engine, stage);
  }

  // The tab buttons are built once and then only updated, so the Materials tab's green blink plays exactly
  // once (when the tab first appears) however often the sheet redraws underneath it.
  renderTabs(state, engine) {
    const container = this.els.sheetTabs;
    if (!this.tabs) {
      container.innerHTML = '';
      const forms = document.createElement('button');
      forms.id = 'tab-forms';
      forms.type = 'button';
      forms.setAttribute('role', 'tab');
      forms.textContent = 'Forms';
      forms.addEventListener('click', () => this.onSelectTab('forms'));
      container.appendChild(forms);
      this.tabs = { forms, mail: null, materials: null };
    }
    const { forms } = this.tabs;
    const formsActive = state.activeTab === 'forms';
    forms.className = `sheet-tab${formsActive ? ' active' : ''}`;
    forms.setAttribute('aria-selected', String(formsActive));

    // Mail: the tab is there once the first letter has come, and counts what he has not opened.
    const mailCfg = engine.data.mail;
    if (mailCfg && state.mail.length) {
      let mailTab = this.tabs.mail;
      if (!mailTab) {
        mailTab = document.createElement('button');
        mailTab.id = 'tab-mail';
        mailTab.type = 'button';
        mailTab.setAttribute('role', 'tab');
        mailTab.addEventListener('click', () => this.onSelectTab('mail'));
        forms.after(mailTab);
        this.tabs.mail = mailTab;
      }
      const unread = engine.unreadMail();
      const mailActive = state.activeTab === 'mail';
      const label = `${mailCfg.tabName || 'Mail'}${unread ? ` (${unread})` : ''}`;
      if (mailTab.textContent !== label) mailTab.textContent = label;
      mailTab.className = `sheet-tab${mailActive ? ' active' : ''}${unread && !mailActive ? ' has-unread' : ''}`;
      mailTab.setAttribute('aria-selected', String(mailActive));
      mailTab.dataset.unread = String(unread);
    } else if (this.tabs.mail) {
      this.tabs.mail.remove();
      this.tabs.mail = null;
    }

    if (!state.materialsUnlocked) {
      if (this.tabs.materials) {
        this.tabs.materials.remove();
        this.tabs.materials = null;
      }
      return;
    }

    const mat = engine.data.materialsTab;
    let tab = this.tabs.materials;
    if (!tab) {
      const reveal = mat.reveal || {};
      tab = document.createElement('button');
      tab.id = 'tab-materials';
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.textContent = mat.tabName || 'Materials';
      if (reveal.blinks) tab.style.setProperty('--tab-blinks', String(reveal.blinks));
      if (reveal.blinkMs) tab.style.setProperty('--tab-blink-ms', `${reveal.blinkMs}ms`);
      tab.classList.add('is-blinking');
      tab.addEventListener('animationend', () => tab.classList.remove('is-blinking'));
      tab.addEventListener('click', () => this.onSelectTab('materials'));
      container.appendChild(tab);
      this.tabs.materials = tab;
    }
    const isActive = state.activeTab === 'materials';
    if (isActive) tab.classList.remove('is-blinking');
    tab.classList.add('sheet-tab');
    tab.classList.toggle('active', isActive);
    tab.classList.toggle('is-new-tab', !isActive);
    tab.setAttribute('aria-selected', String(isActive));
  }

  renderFormsTable(state, engine, stage) {
    const cols = [
      { letter: 'A', label: 'Form #' },
      { letter: 'B', label: 'Office' },
      { letter: 'C', label: 'Status' },
      { letter: 'D', label: 'Stamps Needed' },
      { letter: 'E', label: 'Stamps Held' },
      { letter: 'F', label: 'Fee Paid' },
      { letter: 'G', label: 'Notes' },
    ];
    if (stage.showWhoColumn) {
      cols.push({ letter: 'H', label: 'WHO DECIDED THIS', isWho: true });
    }

    const headTr = document.createElement('tr');
    const cornerTh = document.createElement('th');
    cornerTh.className = 'row-num';
    cornerTh.textContent = '';
    headTr.appendChild(cornerTh);

    for (const col of cols) {
      const th = document.createElement('th');
      if (col.isWho) th.className = 'col-who-header';
      th.innerHTML = `<span class="col-letter">${col.letter}</span>${col.label}`;
      headTr.appendChild(th);
    }
    this.els.head.innerHTML = '';
    this.els.head.appendChild(headTr);

    this.els.body.innerHTML = '';
    state.rows.forEach((row, index) => {
      const def = engine.data.forms[row.formId];
      const office = row.office ? engine.data.offices[row.office] : null;
      const tr = document.createElement('tr');
      const classes = ['sheet-row'];
      if (row.formId === state.selectedFormId) classes.push('is-selected');
      if (row.isTax) classes.push(row.isLiving ? 'row-tax row-living' : 'row-tax');
      else if (row.isCitation) classes.push('row-citation');
      else if (row.voided) classes.push('row-voided');
      else if (row.accidentalApproved) classes.push('row-accidental');
      else if (row.status === 'REJECTED') classes.push('row-rejected');
      tr.className = classes.join(' ');
      tr.dataset.formId = row.formId;
      tr.addEventListener('click', () => this.onSelectForm(row.formId));

      if (stage.colorCodeClerks && office && !row.voided && !row.accidentalApproved && !row.isCitation && !row.isTax) {
        tr.style.backgroundColor = office.clerkColor;
      }

      // Row number
      const tdNum = document.createElement('td');
      tdNum.className = 'row-num';
      tdNum.textContent = String(index + 2);
      tr.appendChild(tdNum);

      // A: Form #
      const tdForm = document.createElement('td');
      tdForm.className = 'cell-form';
      tdForm.innerHTML = `${row.formId}<span class="cell-form-sub">${row.name}</span>`;
      tr.appendChild(tdForm);

      // B: Office (shows clerk first name too once color-coding kicks in)
      const tdOffice = document.createElement('td');
      tdOffice.className = 'cell-office';
      tdOffice.textContent = office
        ? (stage.colorCodeClerks ? `${office.shortName} (${office.clerk.split(' ')[0]})` : office.shortName)
        : (row.officeLabel || 'Town of Alder Bend');
      tr.appendChild(tdOffice);

      // C: Status
      const tdStatus = document.createElement('td');
      tdStatus.className = 'cell-status';
      tdStatus.textContent = row.status;
      tr.appendChild(tdStatus);

      // D: Stamps Needed
      const tdNeeded = document.createElement('td');
      tdNeeded.className = 'cell-stamps';
      const needed = (def && def.stampsNeeded) || [];
      tdNeeded.innerHTML = needed.length
        ? needed.map((sid) => `<span class="stamp-pill">${engine.data.stamps[sid]?.code || sid}</span>`).join('')
        : '—';
      tr.appendChild(tdNeeded);

      // E: Stamps Held (for this form's required stamps)
      const tdHeld = document.createElement('td');
      tdHeld.className = 'cell-stamps';
      const heldForForm = needed.filter((sid) => state.stampsHeld.has(sid));
      tdHeld.innerHTML = heldForForm.length
        ? heldForForm.map((sid) => `<span class="stamp-pill is-held">${engine.data.stamps[sid]?.code || sid} ✓</span>`).join('')
        : '—';
      tr.appendChild(tdHeld);

      // F: Fee Paid
      const tdFee = document.createElement('td');
      tdFee.className = 'cell-fee';
      tdFee.textContent = row.feePaid > 0 ? formatMoney(row.feePaid) : `$0.00 (${formatMoney(def ? def.fee : 0)})`;
      tr.appendChild(tdFee);

      // G: Notes
      const tdNotes = document.createElement('td');
      tdNotes.className = 'cell-notes';
      tdNotes.textContent = row.note;
      tr.appendChild(tdNotes);

      // H: WHO DECIDED THIS (Stage 2+)
      if (stage.showWhoColumn) {
        const tdWho = document.createElement('td');
        tdWho.className = 'cell-who';
        tdWho.textContent = row.whoDecided || '—';
        tr.appendChild(tdWho);
      }

      this.els.body.appendChild(tr);
    });

    // Total Row at bottom of Forms sheet
    const totalTr = document.createElement('tr');
    totalTr.className = 'row-total';
    const tdNum = document.createElement('td');
    tdNum.className = 'row-num';
    tdNum.textContent = String(state.rows.length + 2);
    totalTr.appendChild(tdNum);

    const tdLbl = document.createElement('td');
    tdLbl.colSpan = 5;
    tdLbl.textContent = `TOTAL (${state.rows.length} forms tracked · ${state.rejections} rejections · 0 sewer hookups approved)`;
    totalTr.appendChild(tdLbl);

    const tdSum = document.createElement('td');
    tdSum.className = 'cell-fee';
    tdSum.textContent = formatMoney(state.totalPaid);
    totalTr.appendChild(tdSum);

    const tdNote = document.createElement('td');
    tdNote.textContent = state.totalPaid > 0 ? 'Non-refundable per Ord. 12-A' : '';
    totalTr.appendChild(tdNote);

    if (stage.showWhoColumn) {
      const tdWho = document.createElement('td');
      tdWho.className = 'cell-who';
      tdWho.textContent = 'Alder Bend';
      totalTr.appendChild(tdWho);
    }

    this.els.body.appendChild(totalTr);
  }

  renderMailTable(state, engine, mail) {
    this.els.table.className = 'sheet-table mail-table';
    const letters = ['A', 'B', 'C', 'D', 'E'];
    const headTr = document.createElement('tr');
    const corner = document.createElement('th');
    corner.className = 'row-num';
    headTr.appendChild(corner);
    (mail.columns || []).forEach((col, i) => {
      const th = document.createElement('th');
      th.innerHTML = `<span class="col-letter">${letters[i] || ''}</span>${col}`;
      headTr.appendChild(th);
    });
    this.els.head.innerHTML = '';
    this.els.head.appendChild(headTr);

    this.els.body.innerHTML = '';
    // Newest on top, the way a stack of post sits.
    const stack = [...state.mail].reverse();
    stack.forEach((entry, idx) => {
      const letter = engine.readLetter(entry.id);
      if (!letter) return;
      const tr = document.createElement('tr');
      tr.className = `mail-row${letter.read ? '' : ' is-unread'}${letter.isReply ? ' is-reply' : ''}`;
      tr.dataset.letterId = letter.id;
      tr.tabIndex = 0;
      tr.setAttribute('role', 'button');
      tr.setAttribute('aria-label', `${mail.readLabel || 'Open'}: ${letter.from}, ${letter.subject}`);
      tr.addEventListener('click', () => this.onOpenLetter(letter.id));
      tr.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          this.onOpenLetter(letter.id);
        }
      });
      const cells = [
        ['row-num', String(idx + 2)],
        ['cell-office', `Day ${letter.day}`],
        ['cell-form', letter.from],
        ['cell-notes', letter.subject],
        ['cell-fee', letter.amount > 0 ? formatMoney(letter.amount) : '—'],
        ['cell-status', letter.status],
      ];
      for (const [cls, text] of cells) {
        const td = document.createElement('td');
        td.className = cls;
        td.textContent = text;
        tr.appendChild(td);
      }
      this.els.body.appendChild(tr);
    });
    if (!stack.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = (mail.columns || []).length + 1;
      td.textContent = mail.emptyNote || '';
      tr.appendChild(td);
      this.els.body.appendChild(tr);
    }
  }

  renderMaterialsTable(mat) {
    this.els.table.className = 'sheet-table materials-table';

    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const headTr = document.createElement('tr');
    const corner = document.createElement('th');
    corner.className = 'row-num';
    headTr.appendChild(corner);
    mat.columns.forEach((col, i) => {
      const th = document.createElement('th');
      th.innerHTML = `<span class="col-letter">${letters[i] || ''}</span>${col}`;
      headTr.appendChild(th);
    });
    this.els.head.innerHTML = '';
    this.els.head.appendChild(headTr);

    this.els.body.innerHTML = '';
    mat.rows.forEach((r, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="row-num">${idx + 2}</td>
        <td>${r.item}</td>
        <td>${r.spec}</td>
        <td>${r.quantity}</td>
        <td>${r.supplier}</td>
        <td class="cell-fee">${r.cost}</td>
        <td>${r.notes}</td>
      `;
      this.els.body.appendChild(tr);
    });
  }
}
