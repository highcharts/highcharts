Grid.grid('container', {
    data: {
        columns: {
            sku: [
                'ABC-101', 'ABC-102', 'DEF-201', 'DEF-202', 'XYZ-301',
                'XYZ-302'
            ],
            product: [
                'Apples', 'Pears', 'Plums', 'Bananas', 'Oranges', 'Grapes'
            ],
            stock: [120, 40, 5, 200, 85, 60]
        }
    },
    columnDefaults: {
        filtering: {
            enabled: true,
            inline: true
        }
    },
    columns: [{
        id: 'sku',
        header: {
            format: 'SKU'
        },
        filtering: {
            validationRules: [{
                validate: ({ rawValue }) => /^[A-Z]{3}-\d{3}$/.test(rawValue)
            }]
        }
    }]
});
