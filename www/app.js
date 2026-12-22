(() => {
  const STORAGE_SETTINGS = 'rota_calc_settings_v1';
  const STORAGE_HISTORY = 'rota_calc_history_v1';

  const PRESETS = {
    motoboy: {
      minFee: 12,
      freeKm: 3,
      kmRate: 2.0,
      returnPct: 50,
      waitHour: 24,
      waitFree: 10,
      dispatchFee: 0,
      defaultSpeed: 35
    },
    carro: {
      minFee: 18,
      freeKm: 3,
      kmRate: 2.8,
      returnPct: 70,
      waitHour: 36,
      waitFree: 10,
      dispatchFee: 0,
      defaultSpeed: 40
    },
    frete: {
      minFee: 60,
      freeKm: 5,
      kmRate: 4.5,
      returnPct: 50,
      waitHour: 50,
      waitFree: 15,
      dispatchFee: 20,
      defaultSpeed: 45
    },
    tecnico: {
      minFee: 50,
      freeKm: 5,
      kmRate: 3.0,
      returnPct: 100,
      waitHour: 60,
      waitFree: 15,
      dispatchFee: 15,
      defaultSpeed: 40
    }
  };

  let settings = loadSettings();
  let history = loadHistory();
  let tripType = 'oneway';

  let timerRunning = false;
  let timerStartedAt = 0;
  let timerAccumulatedMs = 0;
  let timerInterval = null;

  const $ = (id) => document.getElementById(id);

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS);
      if (raw) return { ...PRESETS.carro, ...JSON.parse(raw) };
    } catch (_) {}
    return { ...PRESETS.carro };
  }

  function saveSettingsToStorage() {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_HISTORY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return [];
  }

  function saveHistoryToStorage() {
    localStorage.setItem(STORAGE_HISTORY, JSON.stringify(history));
  }

  function brl(val) {
    return (Number(val) || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });
  }

  function num(val) {
    const n = parseFloat(val);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getNowHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function addMinutesToTime(hhmm, minutesToAdd) {
    if (!hhmm || !hhmm.includes(':')) return '--:--';
    const [h, m] = hhmm.split(':').map(Number);
    const total = (h * 60 + m + Math.round(minutesToAdd)) % (24 * 60);
    const nh = Math.floor((total + 1440) % 1440 / 60);
    const nm = (total + 1440) % 60;
    return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
  }

  function formatDuration(mins) {
    const m = Math.round(mins);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem === 0 ? `${h}h` : `${h}h ${rem}min`;
  }

  function showToast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function calculate() {
    const kmOneWay = num($('inp-km').value);
    const speed = Math.max(5, num($('inp-speed').value) || settings.defaultSpeed || 35);
    const manualMinRaw = $('inp-manual-min').value.trim();
    const waitMin = num($('inp-wait-min').value);
    const extraFee = num($('inp-extra').value);
    const discount = num($('inp-discount').value);
    const chargeDispatch = $('chk-charge-dispatch').checked;
    const departure = $('inp-departure').value || getNowHHMM();

    const isRound = tripType === 'roundtrip';
    const kmActualTotal = isRound ? kmOneWay * 2 : kmOneWay;

    const returnMultiplier = isRound ? (settings.returnPct / 100) : 0;
    const kmBillableTotal = kmOneWay + (kmOneWay * returnMultiplier);

    const oneWayDriveMin = manualMinRaw !== '' && num(manualMinRaw) > 0
      ? num(manualMinRaw)
      : (kmOneWay / speed) * 60;
    const totalDriveMin = isRound ? oneWayDriveMin * 2 : oneWayDriveMin;
    const totalTimeMin = totalDriveMin + waitMin;

    const arrivalTime = addMinutesToTime(departure, oneWayDriveMin);
    const endTime = addMinutesToTime(departure, totalTimeMin);

    const minFee = Number(settings.minFee) || 0;
    const freeKm = Number(settings.freeKm) || 0;
    const kmRate = Number(settings.kmRate) || 0;
    const extraKmQty = Math.max(0, kmBillableTotal - freeKm);
    const extraKmCost = extraKmQty * kmRate;

    const waitFree = Number(settings.waitFree) || 0;
    const waitHourRate = Number(settings.waitHour) || 0;
    const billableWaitMin = Math.max(0, waitMin - waitFree);
    const waitCost = (billableWaitMin / 60) * waitHourRate;

    const dispatchCost = chargeDispatch ? (Number(settings.dispatchFee) || 0) : 0;

    const subtotal = minFee + extraKmCost + waitCost + dispatchCost + extraFee;
    const total = Math.max(0, subtotal - discount);

    return {
      client: $('inp-client').value.trim(),
      status: $('inp-status').value,
      tripType,
      isRound,
      kmOneWay,
      kmActualTotal,
      kmBillableTotal,
      extraKmQty,
      oneWayDriveMin,
      totalDriveMin,
      waitMin,
      billableWaitMin,
      totalTimeMin,
      departure,
      arrivalTime,
      endTime,
      minFee,
      freeKm,
      kmRate,
      extraKmCost,
      waitFree,
      waitHourRate,
      waitCost,
      dispatchCost,
      extraFee,
      discount,
      total
    };
  }

  function renderCalculation() {
    const c = calculate();

    $('summary-trip-badge').textContent = c.isRound
      ? `Ida e Volta (retorno ${settings.returnPct}%)`
      : 'Somente Ida';
    $('res-total').textContent = brl(c.total);
    $('res-km-total').textContent = `${c.kmActualTotal.toFixed(1).replace('.', ',')} km`;
    $('res-time-total').textContent = formatDuration(c.totalTimeMin);
    $('res-schedule').textContent = `${c.departure} → ${c.endTime}`;

    $('wait-rate-pill').textContent = `${brl(c.waitHourRate)}/h`;
    $('lbl-dispatch-val').textContent = brl(settings.dispatchFee);

    const rows = [
      {
        label: `Taxa mínima (até ${c.freeKm} km)`,
        sub: `Ida: ${c.kmOneWay.toFixed(1)} km${c.isRound ? ` • Volta cobrada: ${settings.returnPct}%` : ''}`,
        val: brl(c.minFee)
      },
      {
        label: `KM extra (${c.extraKmQty.toFixed(1).replace('.', ',')} km × ${brl(c.kmRate)})`,
        sub: `Distância cobrável: ${c.kmBillableTotal.toFixed(1).replace('.', ',')} km`,
        val: brl(c.extraKmCost)
      },
      {
        label: `Hora parada (${Math.round(c.billableWaitMin)} min cobrados)`,
        sub: c.waitMin > 0
          ? `Espera total: ${Math.round(c.waitMin)} min (${c.waitFree} min grátis)`
          : `Tolerância gratuita: ${c.waitFree} min`,
        val: brl(c.waitCost)
      }
    ];

    if (c.dispatchCost > 0) {
      rows.push({
        label: 'Taxa fixa de saída',
        sub: 'Deslocamento / acionamento',
        val: brl(c.dispatchCost)
      });
    }

    if (c.extraFee > 0) {
      rows.push({
        label: 'Pedágio / Adicional',
        sub: 'Custos extras informados',
        val: brl(c.extraFee)
      });
    }

    if (c.discount > 0) {
      rows.push({
        label: 'Desconto aplicado',
        sub: 'Abatimento no valor final',
        val: `- ${brl(c.discount)}`
      });
    }

    rows.push({
      label: c.isRound ? 'Previsão Saída / Chegada / Retorno' : 'Previsão Saída / Chegada',
      sub: c.isRound
        ? `Saída ${c.departure} • Chegada ${c.arrivalTime} • Retorno ${c.endTime}`
        : `Saída ${c.departure} • Chegada ${c.arrivalTime}`,
      val: formatDuration(c.totalTimeMin)
    });

    rows.push({
      label: 'TOTAL A COBRAR',
      sub: '',
      val: brl(c.total)
    });

    $('breakdown-list').innerHTML = rows.map(r => `
      <li>
        <div>
          <span>${r.label}</span>
          ${r.sub ? `<small>${r.sub}</small>` : ''}
        </div>
        <span>${r.val}</span>
      </li>
    `).join('');
  }

  function buildReceiptText(c) {
    const lines = [
      `*ORÇAMENTO / COBRANÇA DE ROTA*`,
      c.client ? `Cliente/Destino: ${c.client}` : null,
      `Trajeto: ${c.isRound ? 'Ida e Volta' : 'Somente Ida'} (${c.kmActualTotal.toFixed(1).replace('.', ',')} km)`,
      `Horário: Saída ${c.departure} → ${c.isRound ? 'Retorno' : 'Chegada'} ${c.endTime} (${formatDuration(c.totalTimeMin)})`,
      `------------------------`,
      `• Taxa mínima (até ${c.freeKm} km): ${brl(c.minFee)}`,
      c.extraKmCost > 0 ? `• KM extra (${c.extraKmQty.toFixed(1).replace('.', ',')} km): ${brl(c.extraKmCost)}` : null,
      c.waitCost > 0 ? `• Hora parada (${Math.round(c.waitMin)} min): ${brl(c.waitCost)}` : null,
      c.dispatchCost > 0 ? `• Taxa de saída: ${brl(c.dispatchCost)}` : null,
      c.extraFee > 0 ? `• Pedágio/Extra: ${brl(c.extraFee)}` : null,
      c.discount > 0 ? `• Desconto: -${brl(c.discount)}` : null,
      `------------------------`,
      `*TOTAL: ${brl(c.total)}*`
    ].filter(Boolean);
    return lines.join('\n');
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast('Copiado para a área de transferência!');
        return;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('Copiado!');
  }

  function saveCurrentToHistory() {
    const c = calculate();
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: getTodayISO(),
      createdAt: new Date().toISOString(),
      ...c
    };
    history.unshift(entry);
    saveHistoryToStorage();
    updateTodayPill();
    renderHistory();
    showToast('Salvo no histórico do dia!');
  }

  function updateTodayPill() {
    const today = getTodayISO();
    const todayItems = history.filter(h => h.date === today && h.status !== 'Orçamento');
    const sum = todayItems.reduce((acc, item) => acc + (Number(item.total) || 0), 0);
    $('today-mini-total').textContent = `Hoje: ${brl(sum)}`;
  }

  function renderHistory() {
    const selectedDate = $('inp-history-date').value || getTodayISO();
    const dayItems = history.filter(h => h.date === selectedDate);

    const totalVal = dayItems
      .filter(i => i.status !== 'Orçamento')
      .reduce((acc, i) => acc + (Number(i.total) || 0), 0);
    const totalKm = dayItems.reduce((acc, i) => acc + (Number(i.kmActualTotal) || 0), 0);
    const totalWait = dayItems.reduce((acc, i) => acc + (Number(i.waitMin) || 0), 0);

    $('stat-total').textContent = brl(totalVal);
    $('stat-count').textContent = String(dayItems.length);
    $('stat-km').textContent = `${totalKm.toFixed(1).replace('.', ',')} km`;
    $('stat-wait').textContent = formatDuration(totalWait);

    const container = $('history-list');
    if (dayItems.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Nenhum registro nesta data</strong>
          <p style="margin:6px 0 0;font-size:12px;">Faça um cálculo na aba Calcular e toque em "Salvar no Histórico".</p>
        </div>
      `;
      return;
    }

    container.innerHTML = dayItems.map(item => `
      <div class="history-item">
        <div class="history-top">
          <div>
            <div class="history-title">${escapeHtml(item.client || 'Corrida / Atendimento')}</div>
            <div class="history-sub">${item.departure} → ${item.endTime} • ${item.isRound ? 'Ida e Volta' : 'Somente Ida'}</div>
          </div>
          <div class="history-price">
            <div>${brl(item.total)}</div>
            <button type="button" class="status-pill status-${item.status}" data-cycle-status="${item.id}">${item.status}</button>
          </div>
        </div>
        <div class="history-tags">
          <span class="h-tag">📍 ${Number(item.kmActualTotal).toFixed(1).replace('.', ',')} km</span>
          <span class="h-tag">⏱ ${formatDuration(item.totalTimeMin)}</span>
          ${item.waitMin > 0 ? `<span class="h-tag">⏳ Espera ${Math.round(item.waitMin)} min</span>` : ''}
          ${item.extraFee > 0 ? `<span class="h-tag">➕ Extra ${brl(item.extraFee)}</span>` : ''}
        </div>
        <div class="history-actions">
          <button type="button" class="h-btn" data-reload="${item.id}">Recarregar</button>
          <button type="button" class="h-btn" data-copy-item="${item.id}">Copiar</button>
          <button type="button" class="h-btn del" data-del="${item.id}">Excluir</button>
        </div>
      </div>
    `).join('');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fillSettingsForm() {
    $('cfg-min-fee').value = settings.minFee;
    $('cfg-free-km').value = settings.freeKm;
    $('cfg-km-rate').value = settings.kmRate;
    $('cfg-return-pct').value = settings.returnPct;
    $('cfg-wait-hour').value = settings.waitHour;
    $('cfg-wait-free').value = settings.waitFree;
    $('cfg-dispatch').value = settings.dispatchFee;
    $('cfg-default-speed').value = settings.defaultSpeed;
  }

  function getTimerElapsedMs() {
    return timerRunning
      ? timerAccumulatedMs + (Date.now() - timerStartedAt)
      : timerAccumulatedMs;
  }

  function updateTimerDisplay() {
    const totalSec = Math.floor(getTimerElapsedMs() / 1000);
    const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    $('timer-display').textContent = `${h}:${m}:${s}`;
  }

  function toggleTimer() {
    if (!timerRunning) {
      timerRunning = true;
      timerStartedAt = Date.now();
      $('btn-timer-toggle').textContent = '⏸';
      timerInterval = setInterval(updateTimerDisplay, 500);
    } else {
      timerAccumulatedMs += Date.now() - timerStartedAt;
      timerRunning = false;
      $('btn-timer-toggle').textContent = '▶';
      clearInterval(timerInterval);
    }
    updateTimerDisplay();
  }

  function applyTimerToWait() {
    const mins = Math.ceil(getTimerElapsedMs() / 60000);
    $('inp-wait-min').value = mins;
    renderCalculation();
    showToast(`Espera atualizada para ${mins} min`);
  }

  function resetTimer() {
    timerRunning = false;
    timerAccumulatedMs = 0;
    timerStartedAt = 0;
    clearInterval(timerInterval);
    $('btn-timer-toggle').textContent = '▶';
    updateTimerDisplay();
  }

  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        $(btn.dataset.tab).classList.add('active');
        if (btn.dataset.tab === 'tab-history') renderHistory();
        if (btn.dataset.tab === 'tab-settings') fillSettingsForm();
      });
    });

    document.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        tripType = btn.dataset.trip;
        renderCalculation();
      });
    });

    [
      'inp-client', 'inp-km', 'inp-speed', 'inp-departure',
      'inp-manual-min', 'inp-wait-min', 'inp-extra',
      'inp-discount', 'inp-status', 'chk-charge-dispatch'
    ].forEach(id => {
      $(id).addEventListener('input', renderCalculation);
      $(id).addEventListener('change', renderCalculation);
    });

    document.querySelectorAll('[data-add-km]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cur = num($('inp-km').value);
        $('inp-km').value = (cur + Number(btn.dataset.addKm)).toFixed(1).replace(/\.0$/, '');
        renderCalculation();
      });
    });

    $('btn-zero-km').addEventListener('click', () => {
      $('inp-km').value = '0';
      renderCalculation();
    });

    document.querySelectorAll('[data-set-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('inp-speed').value = btn.dataset.setSpeed;
        $('inp-manual-min').value = '';
        renderCalculation();
      });
    });

    $('btn-now').addEventListener('click', () => {
      $('inp-departure').value = getNowHHMM();
      renderCalculation();
    });

    document.querySelectorAll('[data-add-wait]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cur = num($('inp-wait-min').value);
        $('inp-wait-min').value = Math.round(cur + Number(btn.dataset.addWait));
        renderCalculation();
      });
    });

    $('btn-zero-wait').addEventListener('click', () => {
      $('inp-wait-min').value = '0';
      renderCalculation();
    });

    $('btn-timer-toggle').addEventListener('click', toggleTimer);
    $('btn-timer-apply').addEventListener('click', applyTimerToWait);
    $('btn-timer-reset').addEventListener('click', resetTimer);

    $('btn-save-history').addEventListener('click', saveCurrentToHistory);

    $('btn-copy').addEventListener('click', () => {
      copyText(buildReceiptText(calculate()));
    });

    $('btn-whatsapp').addEventListener('click', () => {
      const text = encodeURIComponent(buildReceiptText(calculate()));
      window.open(`https://wa.me/?text=${text}`, '_blank');
    });

    $('btn-clear').addEventListener('click', () => {
      $('inp-client').value = '';
      $('inp-km').value = '0';
      $('inp-manual-min').value = '';
      $('inp-wait-min').value = '0';
      $('inp-extra').value = '0';
      $('inp-discount').value = '0';
      $('inp-departure').value = getNowHHMM();
      resetTimer();
      renderCalculation();
      showToast('Campos limpos');
    });

    $('inp-history-date').addEventListener('change', renderHistory);

    $('history-list').addEventListener('click', (e) => {
      const cycleId = e.target.dataset.cycleStatus;
      const reloadId = e.target.dataset.reload;
      const copyId = e.target.dataset.copyItem;
      const delId = e.target.dataset.del;

      if (cycleId) {
        const item = history.find(i => i.id === cycleId);
        if (item) {
          const order = ['Pago', 'Pendente', 'Orçamento'];
          item.status = order[(order.indexOf(item.status) + 1) % order.length];
          saveHistoryToStorage();
          updateTodayPill();
          renderHistory();
        }
      } else if (reloadId) {
        const item = history.find(i => i.id === reloadId);
        if (item) {
          $('inp-client').value = item.client || '';
          $('inp-km').value = item.kmOneWay;
          $('inp-wait-min').value = item.waitMin;
          $('inp-extra').value = item.extraFee;
          $('inp-discount').value = item.discount;
          $('inp-departure').value = item.departure;
          $('inp-status').value = item.status;
          tripType = item.isRound ? 'roundtrip' : 'oneway';
          document.querySelectorAll('.seg-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.trip === tripType);
          });
          document.querySelector('[data-tab="tab-calc"]').click();
          renderCalculation();
          showToast('Registro carregado na calculadora');
        }
      } else if (copyId) {
        const item = history.find(i => i.id === copyId);
        if (item) copyText(buildReceiptText(item));
      } else if (delId) {
        history = history.filter(i => i.id !== delId);
        saveHistoryToStorage();
        updateTodayPill();
        renderHistory();
        showToast('Item excluído');
      }
    });

    $('btn-copy-day').addEventListener('click', () => {
      const date = $('inp-history-date').value || getTodayISO();
      const dayItems = history.filter(h => h.date === date);
      if (!dayItems.length) {
        showToast('Nenhum registro neste dia');
        return;
      }
      const totalPago = dayItems.filter(i => i.status === 'Pago').reduce((a, b) => a + b.total, 0);
      const totalPend = dayItems.filter(i => i.status === 'Pendente').reduce((a, b) => a + b.total, 0);
      const totalKm = dayItems.reduce((a, b) => a + b.kmActualTotal, 0);
      const lines = [
        `*FECHAMENTO DO DIA (${date})*`,
        `Corridas/Atendimentos: ${dayItems.length}`,
        `KM Total: ${totalKm.toFixed(1).replace('.', ',')} km`,
        `Pago: ${brl(totalPago)}`,
        totalPend > 0 ? `Pendente: ${brl(totalPend)}` : null,
        `*Total Geral (Pago+Pend): ${brl(totalPago + totalPend)}*`,
        `------------------------`,
        ...dayItems.map((it, idx) =>
          `${idx + 1}. ${it.departure} | ${it.client || 'Corrida'} | ${it.kmActualTotal.toFixed(1)} km | ${brl(it.total)} (${it.status})`
        )
      ].filter(Boolean);
      copyText(lines.join('\n'));
    });

    $('btn-export-csv').addEventListener('click', () => {
      const date = $('inp-history-date').value || getTodayISO();
      const dayItems = history.filter(h => h.date === date);
      if (!dayItems.length) {
        showToast('Nenhum registro neste dia');
        return;
      }
      const header = ['Data', 'Saida', 'Retorno', 'Cliente', 'Trajeto', 'KM_Total', 'Espera_Min', 'Status', 'Total_BRL'];
      const rows = dayItems.map(i => [
        i.date,
        i.departure,
        i.endTime,
        `"${(i.client || '').replace(/"/g, '""')}"`,
        i.isRound ? 'Ida e Volta' : 'Somente Ida',
        i.kmActualTotal.toFixed(1),
        Math.round(i.waitMin),
        i.status,
        i.total.toFixed(2)
      ].join(';'));
      const csv = [header.join(';'), ...rows].join('\n');
      try {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `historico-rotas-${date}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('CSV exportado!');
      } catch (_) {
        copyText(csv);
      }
    });

    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = PRESETS[btn.dataset.preset];
        if (!preset) return;
        settings = { ...preset };
        saveSettingsToStorage();
        fillSettingsForm();
        $('inp-speed').value = settings.defaultSpeed;
        renderCalculation();
        showToast(`Perfil "${btn.querySelector('strong').textContent}" aplicado!`);
      });
    });

    $('btn-save-settings').addEventListener('click', () => {
      settings = {
        minFee: num($('cfg-min-fee').value),
        freeKm: num($('cfg-free-km').value),
        kmRate: num($('cfg-km-rate').value),
        returnPct: Math.min(100, Math.max(0, num($('cfg-return-pct').value))),
        waitHour: num($('cfg-wait-hour').value),
        waitFree: num($('cfg-wait-free').value),
        dispatchFee: num($('cfg-dispatch').value),
        defaultSpeed: Math.max(5, num($('cfg-default-speed').value) || 35)
      };
      saveSettingsToStorage();
      $('inp-speed').value = settings.defaultSpeed;
      renderCalculation();
      showToast('Tarifas salvas!');
    });

    $('btn-wipe-history').addEventListener('click', () => {
      if (confirm('Deseja apagar todo o histórico salvo no aparelho?')) {
        history = [];
        saveHistoryToStorage();
        updateTodayPill();
        renderHistory();
        showToast('Histórico apagado');
      }
    });
  }

  function init() {
    const now = new Date();
    $('header-date').textContent = now.toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: 'short'
    });
    $('inp-departure').value = getNowHHMM();
    $('inp-speed').value = settings.defaultSpeed;
    $('inp-history-date').value = getTodayISO();

    fillSettingsForm();
    bindEvents();
    updateTodayPill();
    renderCalculation();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
