/* DiamondCrafts Printing House – Invoice Generator
   Pure client-side. Settings are saved in the browser (localStorage). */
(function () {
  'use strict';

  const STORE_KEY = 'diamondcrafts-invoice-v3';
  const $ = (id) => document.getElementById(id);

  const todayISO = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  const DEFAULTS = {
    date: todayISO(), invNo: '0001', customer: 'Customer Name',
    items: [
      { desc: 'A4 Vinyl Sticker', qty: 2, price: 50 },
      { desc: '  with Matte Finish', qty: 2, price: 10 }
    ],
    dpMode: 'none',
    dpCustom: 0,
    delivery: 0,
    note1: 'A **50% down payment** is required upon order confirmation. Alternatively, full payment may be made at the time of confirmation.',
    note2: 'Balance (if applicable) must be settled prior to delivery or shipment.',
    payType: '',
    sigText: '',
    sigImg: '',
    sigCaption: 'Cashier / Authorized Representative'
  };

  let state = load();

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (saved) return Object.assign({}, clone(DEFAULTS), saved);
    } catch (e) { /* ignore */ }
    return clone(DEFAULTS);
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage full / blocked */ }
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  const money = (n) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmtDate(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return m + '/' + d + '/' + y;
  }

  /* ----- simple inline markup: **text** => red bold ----- */
  function noteHTML(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<b class="r">$1</b>');
  }

  /* ----- text inputs bound to state ----- */
  const textFields = ['date', 'invNo', 'customer', 'note1', 'note2',
    'sigText', 'sigCaption'];
  const numFields = ['delivery', 'dpCustom'];

  textFields.forEach((k) => {
    $(k).addEventListener('input', (e) => { state[k] = e.target.value; update(); });
  });
  numFields.forEach((k) => {
    $(k).addEventListener('input', (e) => { state[k] = parseFloat(e.target.value) || 0; update(); });
  });
  $('dpMode').addEventListener('change', (e) => { state.dpMode = e.target.value; update(); });

  /* ----- image uploads (stored as data URLs) ----- */
  function bindImage(inputId, stateKey, resetId) {
    $(inputId).addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { state[stateKey] = r.result; update(); };
      r.readAsDataURL(f);
    });
    $(resetId).addEventListener('click', () => {
      state[stateKey] = '';
      $(inputId).value = '';
      update();
    });
  }
  bindImage('sigFile', 'sigImg', 'sigReset');
  const PAY_LABEL = { gcash: 'GCash', bank: 'Bank Transfer' };
  const QR_SRC = { gcash: 'qr-gcash.jpg', bank: 'qr-bank.jpg' };
  $('payType').addEventListener('change', (e) => { state.payType = e.target.value; update(); });

  /* ----- item rows ----- */
  function buildItemRows() {
    const box = $('itemRows');
    box.innerHTML = '<div class="item-row head"><span>Description</span><span>Qty</span><span>Price</span><span></span></div>';
    state.items.forEach((it, i) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML =
        '<input type="text" data-k="desc" placeholder="Item description">' +
        '<input type="number" data-k="qty" min="0" step="1">' +
        '<input type="number" data-k="price" min="0" step="0.01">' +
        '<button type="button" class="rm" title="Remove">×</button>';
      const [d, q, p] = row.querySelectorAll('input');
      d.value = it.desc; q.value = it.qty; p.value = it.price;
      d.addEventListener('input', () => { it.desc = d.value; update(); });
      q.addEventListener('input', () => { it.qty = parseFloat(q.value) || 0; update(); });
      p.addEventListener('input', () => { it.price = parseFloat(p.value) || 0; update(); });
      row.querySelector('.rm').addEventListener('click', () => {
        state.items.splice(i, 1);
        buildItemRows();
        update();
      });
      box.appendChild(row);
    });
  }
  $('addItem').addEventListener('click', () => {
    state.items.push({ desc: '', qty: 1, price: 0 });
    buildItemRows();
    update();
  });

  /* ----- calculations ----- */
  function totals() {
    const total = state.items.reduce((s, it) => s + (it.qty || 0) * (it.price || 0), 0);
    let dp = 0;
    if (state.dpMode === 'half') dp = total / 2;
    else if (state.dpMode === 'custom') dp = Math.min(state.dpCustom || 0, total);
    const delivery = state.delivery || 0;
    const balance = Math.max(0, total + delivery - dp);
    return { total, dp, delivery, balance };
  }

  /* ----- render preview ----- */
  function update() {
    $('vDate').textContent = fmtDate(state.date);
    $('vInvNo').textContent = state.invNo;
    $('vCustomer').textContent = state.customer;

    // items
    let n = 0;
    $('vItems').innerHTML = state.items.map((it) => {
      const raw = String(it.desc || '');
      const sub = /^\s/.test(raw);
      if (!sub) n++;
      const line = (it.qty || 0) * (it.price || 0);
      return '<tr class="' + (n % 2 === 0 ? 'alt' : '') + (sub ? ' sub-row' : '') + '">' +
        '<td class="c-no">' + (sub ? '' : n) + '</td>' +
        '<td class="c-desc' + (sub ? ' sub' : '') + '">' + esc(raw.trim()) + '</td>' +
        '<td class="c-qty">' + (it.qty || 0) + '</td>' +
        '<td class="c-price">' + money(it.price) + '</td>' +
        '<td class="c-total">' + money(line) + '</td></tr>';
    }).join('');

    $('vNote1').innerHTML = noteHTML(state.note1);
    $('vNote2').innerHTML = noteHTML(state.note2);
    const pm = PAY_LABEL[state.payType];
    $('vPay').hidden = !pm;
    $('vPayBar').classList.toggle('ghost', !pm);
    $('vQrCard').hidden = !pm;
    if (pm) {
      $('vPayMethod').textContent = pm;
      $('vQrImg').src = QR_SRC[state.payType];
    }

    const t = totals();
    $('vTotal').textContent = money(t.total);
    $('vDp').textContent = money(t.dp);
    $('vDpLabel').textContent = state.dpMode === 'half' ? '50% DOWNPAYMENT :' : 'DOWNPAYMENT :';
    $('vDel').textContent = money(t.delivery);
    $('vBal').textContent = money(t.balance);

    // signature
    const sig = $('vSig');
    if (state.sigImg) sig.innerHTML = '<img alt="Signature" src="' + state.sigImg + '">';
    else sig.textContent = state.sigText;
    $('vSigCap').textContent = state.sigCaption;

    $('dpCustomWrap').hidden = state.dpMode !== 'custom';
    save();
  }

  /* ----- sync form <- state ----- */
  function fillForm() {
    textFields.forEach((k) => { $(k).value = state[k] == null ? '' : state[k]; });
    numFields.forEach((k) => { $(k).value = state[k]; });
    $('dpMode').value = state.dpMode;
    $('payType').value = state.payType || '';
    buildItemRows();
  }

  /* ----- preview scaling to fit screen ----- */
  function fit() {
    const stage = document.querySelector('.stage');
    const scaler = $('scaler');
    const avail = stage.clientWidth - 40;
    const s = Math.min(1, avail / 794);
    scaler.style.transform = 'scale(' + s + ')';
    scaler.style.height = ($('invoice').offsetHeight * s) + 'px';
    scaler.style.width = '794px';
    scaler.style.marginRight = (794 * s - 794) + 'px';
  }
  window.addEventListener('resize', fit);

  /* ----- actions ----- */
  $('printBtn').addEventListener('click', () => window.print());

  $('pngBtn').addEventListener('click', async () => {
    if (typeof html2canvas === 'undefined') {
      alert('PNG export needs the html2canvas library (internet connection). Use Print / Save as PDF instead.');
      return;
    }
    const scaler = $('scaler');
    const prev = scaler.style.transform;
    scaler.style.transform = 'none';
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const canvas = await html2canvas($('invoice'), { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      const a = document.createElement('a');
      const name = (state.customer || 'invoice').replace(/[^\w\-]+/g, '_');
      a.download = 'invoice_' + name + '_' + (state.date || todayISO()) + '.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
    } finally {
      scaler.style.transform = prev;
      fit();
    }
  });

  $('resetBtn').addEventListener('click', () => {
    if (!confirm('Reset everything back to the defaults?')) return;
    state = clone(DEFAULTS);
    state.date = todayISO();
    ['sigFile'].forEach((id) => { $(id).value = ''; });
    fillForm();
    update();
    fit();
  });

  /* ----- go ----- */
  if (!state.date) state.date = todayISO();
  fillForm();
  update();
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  // keep the preview scale right when the sheet height changes (items added, long notes)
  if (window.ResizeObserver) new ResizeObserver(fit).observe($('invoice'));
})();
