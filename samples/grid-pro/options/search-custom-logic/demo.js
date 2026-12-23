Grid.grid('container', {
    caption: {
        text: 'Employees'
    },
    data: {
        columns: {
            name: [
                'John Smith', 'Anna Nowak', 'Ola Nordmann', 'Maria Garcia',
                'John Berg', 'Kari Hansen', 'Piotr Lis', 'Emma Larsen'
            ],
            city: [
                'Oslo', 'Warsaw', 'Bergen', 'Madrid',
                'Oslo', 'Oslo', 'Krakow', 'Bergen'
            ],
            salary: [52000, 61000, 48000, 55000, 67000, 51000, 45000, 63000]
        }
    },
    lang: {
        search: 'Name, city or minimum salary'
    },
    search: {
        enabled: true,
        value: '60000',
        getRules: function (text) {
            const salary = Number(text);

            // Numbers filter by minimum salary, text by name or city prefix
            return isNaN(salary) ? {
                logic: 'or',
                rules: ['name', 'city'].map(columnId => ({
                    columnId,
                    operator: 'beginsWith',
                    value: text
                }))
            } : {
                rules: [{
                    columnId: 'salary',
                    operator: 'greaterThanOrEqualTo',
                    value: salary
                }]
            };
        }
    }
});
