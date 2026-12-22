const invoices = [
    ['INV-2101', 'Northwind Systems', 'Pending', 128400, '2026-01-12'],
    ['INV-2102', 'Bluefin Group', 'Approved', 98250, '2026-01-14'],
    ['INV-2103', 'Summit Outfitters', 'Overdue', 74900, '2025-12-02'],
    ['INV-2104', 'Nordic Manufacturing', 'Pending', 112600, '2026-01-19'],
    ['INV-2105', 'Luma Foods', 'Approved', 68100, '2026-01-21'],
    ['INV-2106', 'Mercury Sports', 'Pending', 54300, '2026-02-02'],
    ['INV-2107', 'Pacific Logistics', 'Overdue', 88700, '2025-11-28'],
    ['INV-2108', 'Harbor Retail', 'Pending', 62450, '2026-02-05'],
    ['INV-2109', 'Cedar Interiors', 'Approved', 143900, '2026-01-30'],
    ['INV-2110', 'Vantage Media', 'Pending', 39800, '2026-02-11'],
    ['INV-2111', 'Ironwood Tools', 'Overdue', 95200, '2025-12-15'],
    ['INV-2112', 'Solstice Energy', 'Approved', 187300, '2026-02-18'],
    ['INV-2113', 'Alpine Textiles', 'Pending', 47600, '2026-02-20'],
    ['INV-2114', 'Beacon Analytics', 'Approved', 76400, '2026-03-01'],
    ['INV-2115', 'Granite Partners', 'Pending', 158000, '2026-03-04'],
    ['INV-2116', 'Tidewater Marine', 'Overdue', 66900, '2025-12-21'],
    ['INV-2117', 'Fjord Interiors', 'Approved', 83350, '2026-03-09'],
    ['INV-2118', 'Lantern Studios', 'Pending', 51200, '2026-03-12'],
    ['INV-2119', 'Copperline Rail', 'Approved', 124750, '2026-03-16'],
    ['INV-2120', 'Meridian Health', 'Pending', 93100, '2026-03-22'],
    ['INV-2121', 'Saltwater Brewing', 'Overdue', 42800, '2026-01-05'],
    ['INV-2122', 'Keystone Freight', 'Approved', 109500, '2026-03-27'],
    ['INV-2123', 'Aurora Robotics', 'Pending', 172400, '2026-04-02'],
    ['INV-2124', 'Willow Creek Farms', 'Approved', 58900, '2026-04-08']
];

const amountOf = {};
const customerOf = {};

invoices.forEach(([id, customer, , amount]) => {
    amountOf[id] = amount;
    customerOf[id] = customer;
});

const money = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
});

const ui = {
    count: document.getElementById('count'),
    total: document.getElementById('total'),
    chips: document.getElementById('chips')
};

function renderSummary(rowIds) {
    const total = rowIds.reduce((sum, id) => sum + amountOf[id], 0);

    ui.count.textContent = rowIds.length;
    ui.total.textContent = money.format(total);
    ui.chips.textContent = '';

    rowIds.forEach(id => {
        const chip = document.createElement('li');
        chip.className = 'chip';
        chip.textContent = customerOf[id];
        ui.chips.appendChild(chip);
    });
}

Grid.grid('container', {
    gridKey: 'YOUR-GRID-KEY-HERE',
    data: {
        idColumn: 'Invoice',
        columns: {
            Invoice: invoices.map(row => row[0]),
            Customer: invoices.map(row => row[1]),
            Status: invoices.map(row => row[2]),
            Amount: invoices.map(row => row[3]),
            Due: invoices.map(row => row[4])
        }
    },
    rowSelection: {
        enabled: true,
        mode: 'multiple',
        checkbox: {
            enabled: true
        }
    },
    columns: [{
        id: 'Amount',
        cells: {
            format: '${value:,.0f}'
        }
    }],
    pagination: {
        enabled: true,
        pageSize: 8,
        controls: {
            pageSizeSelector: {
                enabled: false
            }
        }
    },
    events: {
        afterRowSelectionChange: function (e) {
            renderSummary(e.selectedRowIds);
        }
    }
}, true).then(grid => {
    grid.rowSelection.select(['INV-2103', 'INV-2112']);

    document.getElementById('clear').addEventListener('click', () => {
        grid.rowSelection.clear();
        renderSummary(grid.rowSelection.getSelectedRowIds());
    });
});
