(() => {
  const cutoff = Date.parse('2027-01-11T00:00:00+05:30');
  function update() {
    const left = cutoff - Date.now();
    document.querySelector('#season').hidden = left <= 0;
    document.querySelector('#regular').hidden = left > 0;
    if (left > 0) setTimeout(update, Math.min(left, 86400000));
  }
  update();
})();
