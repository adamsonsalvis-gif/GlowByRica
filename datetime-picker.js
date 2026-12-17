// Availability-aware date & time picker for the contact form.
// Reads only taken slots / blocked days via get_public_availability()
// -- no client details are exposed to the public site.
(function() {
    const trigger = document.getElementById('dtTrigger');
    const popup = document.getElementById('dtPopup');
    const grid = document.getElementById('dtGrid');
    const monthLabel = document.getElementById('dtMonthLabel');
    const slotsPanel = document.getElementById('dtSlots');
    const slotsTitle = document.getElementById('dtSlotsTitle');
    const slotGrid = document.getElementById('dtSlotGrid');
    const hiddenInput = document.getElementById('dtValue');
    if (!trigger) return;

    // Clients pick a time-of-day period rather than an exact hour; Rica confirms
    // the precise time when she gets in touch. Each period still maps to the
    // underlying hourly slots so we can tell when a whole period is booked out.
    const PERIODS = [
        { key: 'Morning',   label: 'Morning',   sub: '9am – 12pm', hours: [9, 10, 11] },
        { key: 'Afternoon', label: 'Afternoon', sub: '12pm – 5pm', hours: [12, 13, 14, 15, 16] },
        { key: 'Evening',   label: 'Evening',   sub: '5pm – 9pm',  hours: [17, 18, 19, 20, 21] }
    ];
    const SLOT_HOURS = PERIODS.flatMap(p => p.hours); // 9:00 .. 21:00 starts (last ends 22:00)

    const now = new Date();
    let viewYear = now.getFullYear();
    let viewMonth = now.getMonth();
    let bookedMap = {};        // 'YYYY-MM-DD' -> Set('HH:MM')
    let blockedSet = new Set(); // fully unavailable days
    let selectedDay = null;
    let loadedOnce = false;

    const pad = n => String(n).padStart(2, '0');
    const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];

    function todayStr() {
        const d = new Date();
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    async function loadMonth() {
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const from = `${viewYear}-${pad(viewMonth + 1)}-01`;
        const to = `${viewYear}-${pad(viewMonth + 1)}-${pad(daysInMonth)}`;

        monthLabel.textContent = `${monthNames[viewMonth]} ${viewYear}`;
        grid.innerHTML = '<div class="dt-loading">Loading availability…</div>';
        slotsPanel.style.display = 'none';
        selectedDay = null;

        let rows = [];
        try {
            const { data, error } = await supabaseClient.rpc('get_public_availability', { from_date: from, to_date: to });
            if (error) throw error;
            rows = data || [];
        } catch (err) {
            grid.innerHTML = '<div class="dt-loading">Couldn\'t load availability — please mention your preferred time in the message instead.</div>';
            return;
        }

        bookedMap = {};
        blockedSet = new Set();
        rows.forEach(r => {
            if (r.slot === null) {
                blockedSet.add(r.day);
            } else {
                if (!bookedMap[r.day]) bookedMap[r.day] = new Set();
                bookedMap[r.day].add(r.slot.slice(0, 5));
            }
        });

        renderGrid();
    }

    function renderGrid() {
        grid.innerHTML = '';
        ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach(d => {
            const label = document.createElement('div');
            label.className = 'dt-day-label';
            label.textContent = d;
            grid.appendChild(label);
        });

        const firstOfMonth = new Date(viewYear, viewMonth, 1);
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;
        const today = todayStr();

        for (let i = 0; i < leadingBlanks; i++) {
            const blank = document.createElement('div');
            blank.className = 'dt-cell empty';
            grid.appendChild(blank);
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`;
            const cell = document.createElement('div');
            cell.className = 'dt-cell';
            cell.textContent = day;

            const fullyBooked = bookedMap[dateStr] && bookedMap[dateStr].size >= SLOT_HOURS.length;
            const unavailable = dateStr < today || blockedSet.has(dateStr) || fullyBooked;

            if (unavailable) {
                cell.classList.add('disabled');
            } else {
                if (dateStr === selectedDay) cell.classList.add('selected-day');
                cell.addEventListener('click', () => selectDay(dateStr, cell));
            }
            grid.appendChild(cell);
        }
    }

    function selectDay(dateStr, cell) {
        selectedDay = dateStr;
        grid.querySelectorAll('.dt-cell.selected-day').forEach(c => c.classList.remove('selected-day'));
        cell.classList.add('selected-day');

        const d = new Date(dateStr + 'T00:00:00');
        const nice = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
        slotsTitle.textContent = `Preferred time of day — ${nice}`;
        slotGrid.innerHTML = '';

        const taken = bookedMap[dateStr] || new Set();
        PERIODS.forEach(period => {
            const periodFull = period.hours.every(h => taken.has(`${pad(h)}:00`));
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dt-slot';
            btn.innerHTML = `${period.label}<span class="dt-slot-sub">${period.sub}</span>`;
            if (periodFull) {
                btn.classList.add('booked');
                btn.disabled = true;
            } else {
                btn.addEventListener('click', () => {
                    hiddenInput.value = `${nice}, ${period.label}`;
                    trigger.textContent = `${nice}, ${period.label}`;
                    trigger.classList.add('selected');
                    closePopup();
                });
            }
            slotGrid.appendChild(btn);
        });

        slotsPanel.style.display = 'block';
    }

    function closePopup() {
        popup.classList.remove('open');
        trigger.classList.remove('open');
    }

    trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const opening = !popup.classList.contains('open');
        popup.classList.toggle('open');
        trigger.classList.toggle('open');
        if (opening && !loadedOnce) {
            loadedOnce = true;
            loadMonth();
        }
    });

    popup.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', closePopup);

    document.getElementById('dtPrev').addEventListener('click', () => {
        viewMonth--;
        if (viewMonth < 0) { viewMonth = 11; viewYear--; }
        loadMonth();
    });

    document.getElementById('dtNext').addEventListener('click', () => {
        viewMonth++;
        if (viewMonth > 11) { viewMonth = 0; viewYear++; }
        loadMonth();
    });
})();
