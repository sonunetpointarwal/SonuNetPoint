(function initAgeCalculator() {
  const form = document.getElementById('age-calc-form');
  const dobInput = document.getElementById('calc-dob');
  const asOnInput = document.getElementById('calc-as-on');
  const minInput = document.getElementById('calc-min-age');
  const maxInput = document.getElementById('calc-max-age');
  const resetBtn = document.getElementById('age-calc-reset');
  const errEl = document.getElementById('age-calc-err');
  const resultEl = document.getElementById('age-calc-result');
  const ymdEl = document.getElementById('age-result-ymd');
  const eligEl = document.getElementById('age-eligibility-badge');
  const monthsEl = document.getElementById('age-stat-months');
  const weeksEl = document.getElementById('age-stat-weeks');
  const daysEl = document.getElementById('age-stat-days');
  const bdayEl = document.getElementById('age-stat-bday');

  if (!form || !dobInput || !asOnInput) return;

  function todayYmd() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (!asOnInput.value) {
    asOnInput.value = todayYmd();
  }

  function parseYmdUtc(ymd) {
    const parts = String(ymd || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
    const [y, m, d] = parts;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return { y, m, d, dt };
  }

  function daysInMonthUtc(year, month1Based) {
    return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  }

  function calculate() {
    errEl.hidden = true;
    errEl.textContent = '';

    const dob = parseYmdUtc(dobInput.value);
    const asOn = parseYmdUtc(asOnInput.value);
    if (!dob || !asOn) {
      errEl.textContent = 'Kripya sahi Date of Birth aur Age as on Date chunein.';
      errEl.hidden = false;
      resultEl.hidden = true;
      return;
    }

    if (dob.dt.getTime() > asOn.dt.getTime()) {
      errEl.textContent = 'Date of Birth cut-off date se baad ki nahi ho sakti.';
      errEl.hidden = false;
      resultEl.hidden = true;
      return;
    }

    let years = asOn.y - dob.y;
    let months = asOn.m - dob.m;
    let days = asOn.d - dob.d;

    if (days < 0) {
      months -= 1;
      const prevMonth = asOn.m === 1 ? 12 : asOn.m - 1;
      const prevYear = asOn.m === 1 ? asOn.y - 1 : asOn.y;
      days += daysInMonthUtc(prevYear, prevMonth);
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    const totalDays = Math.floor((asOn.dt.getTime() - dob.dt.getTime()) / 86400000);
    const totalWeeks = Math.floor(totalDays / 7);
    const totalMonths = years * 12 + months;

    let nextBday = new Date(Date.UTC(asOn.y, dob.m - 1, dob.d));
    if (nextBday.getTime() < asOn.dt.getTime()) {
      nextBday = new Date(Date.UTC(asOn.y + 1, dob.m - 1, dob.d));
    }
    const daysToBday = Math.round((nextBday.getTime() - asOn.dt.getTime()) / 86400000);

    ymdEl.textContent = `${years} Years, ${months} Months, ${days} Days`;
    monthsEl.textContent = `${totalMonths.toLocaleString('en-IN')} Months`;
    weeksEl.textContent = `${totalWeeks.toLocaleString('en-IN')} Weeks`;
    daysEl.textContent = `${totalDays.toLocaleString('en-IN')} Days`;
    bdayEl.textContent = daysToBday === 0 ? 'Happy Birthday! 🎉' : `${daysToBday} Days`;

    const minAge = minInput.value !== '' ? Number(minInput.value) : null;
    const maxAge = maxInput.value !== '' ? Number(maxInput.value) : null;

    if ((minAge !== null && Number.isFinite(minAge)) || (maxAge !== null && Number.isFinite(maxAge))) {
      let eligible = true;
      let msg = '✅ Aap is form ke liye ELIGIBLE hain (Age Limit ke andar)';
      if (minAge !== null && Number.isFinite(minAge) && years < minAge) {
        eligible = false;
        msg = `❌ Underage: Minimum ${minAge} Years chahiye (Aapki age ${years} Years hai)`;
      } else if (
        maxAge !== null &&
        Number.isFinite(maxAge) &&
        (years > maxAge || (years === maxAge && (months > 0 || days > 0)))
      ) {
        eligible = false;
        msg = `❌ Overage: Maximum ${maxAge} Years limit hai (Notification mein age relaxation check karein)`;
      }
      eligEl.textContent = msg;
      eligEl.className = `age-eligibility-badge ${eligible ? 'is-ok' : 'is-no'}`;
      eligEl.hidden = false;
    } else {
      eligEl.hidden = true;
    }

    resultEl.hidden = false;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    calculate();
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      dobInput.value = '';
      asOnInput.value = todayYmd();
      minInput.value = '';
      maxInput.value = '';
      errEl.hidden = true;
      resultEl.hidden = true;
    });
  }
})();
