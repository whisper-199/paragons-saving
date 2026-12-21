// Copy into the same Apps Script project as the reviewed registration service.
// If the project already has doGet(), integrate this HTML route there.
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('Paragons Saving');
}

// Called asynchronously from the HTML-service page; never returns member data.
function registerSavingsMember(input) {
  const fail = () => ({ ok: false });
  const clean = (value) => typeof value === 'string' ? value.trim() : '';
  if (!input || input.acceptedTerms !== true) return fail();

  const firstName = clean(input.firstName);
  const lastName = clean(input.lastName);
  const email = clean(input.email).toLowerCase();
  const phone = clean(input.phone);
  const password = typeof input.password === 'string' ? input.password : '';
  if (!firstName || firstName.length > 100 || !lastName || lastName.length > 100 ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      phone.length > 40 || password.length < 6 || password.length > 256) return fail();

  if (typeof createPendingRegistration_ !== 'function') return fail();
  try {
    // The private service must enforce its own credential and abuse controls,
    // and confirm this request only after a pending registration is committed.
    const saved = createPendingRegistration_({
      firstName, lastName, email, phone, password, acceptedTerms: true
    });
    return saved?.created === true && saved.status === 'pending_approval'
      ? { ok: true, status: 'pending_approval' }
      : fail();
  } catch (_) {
    // Never return service errors or credentials to the browser.
    return fail();
  }
}
