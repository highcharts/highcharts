Grid.grid('container', {
    data: {
        columns: {
            product: ['Apple', 'Pear', 'Plum', 'Banana'],
            weight: [100, 60, 30, 200],
            price: [1.5, 2.53, 5, 4.5],
            stock: [12, 40, 5, 28]
        }
    },
    columnDefaults: {
        moving: {
            enabled: true
        }
    },
    columns: [{
        id: 'product',
        moving: {
            enabled: false
        }
    }]
});
