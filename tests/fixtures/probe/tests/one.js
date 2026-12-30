await t.until(() => window.add, 5, '载入'); t.check(add(1, 1) === 2, '一加一不等于二');
