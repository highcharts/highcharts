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
            department: [
                'Sales', 'Engineering', 'Support', 'Sales',
                'Engineering', 'Marketing', 'Support', 'Engineering'
            ],
            salary: [52000, 61000, 48000, 55000, 67000, 51000, 45000, 63000]
        }
    },
    search: {
        enabled: true,
        value: 'john oslo'
    }
});
