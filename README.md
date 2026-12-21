# Paragons Saving: verified signup

Signup no longer treats an unreadable cross-origin response as success. It
clears the form and shows success only when the server confirms a pending
registration. Missing service, rejected responses and connection errors
leave the form intact. The static GitHub Pages version intentionally cannot
submit registrations.

## Apps Script integration

1. Open the existing Apps Script project in a **test** environment. Create an
   HTML file named `Index` from this branch's `index.html`. Add
   `apps-script/Signup.gs`. If there is already a `doGet`, integrate the
   HTML-service route into it instead of defining it twice.
2. Wire `createPendingRegistration_(input)` to your reviewed private signup
   service. Return `{created:true, status:'pending_approval'}` only **after**
   a validated pending registration is committed. Reject duplicates and
   invalid requests, apply rate limits, and use a supported identity system;
   never log or store plaintext credentials. Do not put real member data in
   GitHub. Until the real service is wired, the wrapper rejects requests.
3. In the restricted deployment, test with fictional accounts: successful
   pending registration, rejection, repeated submission, and server failure
   after an attempted write. Confirm both the server record and the UI. The
   existing login implementation is separate and needs a security review
   before the app handles real accounts. This branch does not deploy the app
   or change the existing login.

See [Google's HTML-service call guide](https://developers.google.com/apps-script/guides/html/reference/run).
Run the local regression tests with `node --test`. They do not contact the
live Apps Script service.
