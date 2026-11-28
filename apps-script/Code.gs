/** Paste into a standalone Apps Script project owned by Wesley. */
function setup() {
  var owner = Session.getEffectiveUser().getEmail().toLowerCase();
  if (owner !== 'welsey5950610@gmail.com') throw new Error('Please run setup as welsey5950610@gmail.com.');
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('BOOKING_SHEET_ID');
  var book = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create('Private date invitations');
  props.setProperty('BOOKING_SHEET_ID', book.getId());
  var sheet = book.getSheetByName('Invitations') || book.insertSheet('Invitations');
  if (!sheet.getLastRow()) {
    sheet.appendRow(['Reference', 'Request key', 'Payload hash', 'Received (UTC)', 'Status', 'Name', 'Possible days', 'Plans by day', 'Contact method', 'Contact info', 'Note']);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 11).setFontWeight('bold').setBackground('#7959dd').setFontColor('#ffffff');
    sheet.setColumnWidth(6, 160); sheet.setColumnWidth(7, 200); sheet.setColumnWidth(8, 400);
    sheet.setColumnWidth(10, 240); sheet.setColumnWidth(11, 280);
    sheet.hideColumns(2, 2);
  }
  console.log('Your private inbox: ' + book.getUrl());
  return book.getUrl();
}

function doGet() { return json_({ ok: true, service: 'Invitation inbox' }); }

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 65000) throw new Error('Invalid invitation size.');
    var request = JSON.parse(raw);
    if (typeof request.requestKey !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(request.requestKey)) throw new Error('Invalid request key.');
    var booking = validate_(request.booking);
    if (!lock.tryLock(10000)) throw new Error('The inbox is busy. Please try again.');
    var id = PropertiesService.getScriptProperties().getProperty('BOOKING_SHEET_ID');
    if (!id) throw new Error('The inbox has not been set up yet.');
    var sheet = SpreadsheetApp.openById(id).getSheetByName('Invitations');
    if (!sheet) throw new Error('The inbox sheet is missing.');
    var hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(booking), Utilities.Charset.UTF_8).map(function(n) { return ('0' + ((n + 256) % 256).toString(16)).slice(-2); }).join('');
    if (sheet.getLastRow() > 1) {
      var previous = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).createTextFinder(request.requestKey).matchEntireCell(true).useRegularExpression(false).findNext();
      if (previous) {
        var row = sheet.getRange(previous.getRow(), 1, 1, 3).getValues()[0];
        if (row[2] !== hash) throw new Error('This request key has already been used.');
        return json_({ ok: true, id: row[0], status: 'pending' });
      }
    }
    var cache = CacheService.getScriptCache();
    var rateKey = 'submissions-' + Math.floor(Date.now() / 60000);
    var count = Number(cache.get(rateKey) || 0);
    if (count >= 20) throw new Error('The inbox is busy. Please try again in a minute.');
    cache.put(rateKey, String(count + 1), 120);
    var reference = Utilities.getUuid();
    var planText = booking.dates.map(function(day) { var p = booking.plans[day]; return day + '\nFood: ' + p.food + '\nActivity: ' + p.activity; }).join('\n\n');
    // Prefix user-controlled cells with an apostrophe to prevent sheet formulas.
    function literal(value) { return "'" + value; }
    var values = [reference, request.requestKey, hash, new Date().toISOString(), 'pending', literal(booking.name), literal(booking.dates.join('\n')), literal(planText), literal(booking.method), literal(booking.contact), literal(booking.note)];
    var target = sheet.getRange(sheet.getLastRow() + 1, 1, 1, values.length);
    target.setValues([values]);
    // Commit the row before reporting success. Formatting is configured in setup.
    SpreadsheetApp.flush();
    return json_({ ok: true, id: reference, status: 'pending' });
  } catch (error) {
    var message = error && error.message || '';
    // Do not expose Google resource IDs or internal authorization errors publicly.
    var safe = /^(Please |Choose |Invalid |One of |This request |The inbox )/.test(message);
    return json_({ ok: false, error: safe ? message : 'Unable to save your invitation. Please try again.' });
  } finally { if (lock.hasLock()) lock.releaseLock(); }
}

function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }

function validate_(value) {
  function text(s, max) { return typeof s === 'string' && s.trim().length > 0 && s.length <= max; }
  var methods = ['insta', 'snap', 'whatsapp', 'gmail', 'discord', 'riot', 'phone number', 'your mom’s number', 'linkedin', 'spotify'];
  var foods = ['sushi', 'pho', 'indian food', 'chinese food', 'fried chicken', 'pizza', 'Wesley Lin'];
  var activities = ['take a walk and have ciggies', 'coffee shop and chat', 'billiard', 'grab a drink', 'thrifting and pick clothes for others', 'rave', 'clubbing', 'hike', 'netflix and chill', 'disney plus and chill', 'hbo and chill', 'smoking shit and chill', 'cuddle'];
  if (!value || !text(value.name, 60) || !text(value.contact, 200) || methods.indexOf(value.method) < 0 || typeof value.note !== 'string' || value.note.length > 500) throw new Error('Please check your name, contact info, and note.');
  if (!Array.isArray(value.dates) || !value.dates.length || value.dates.length > 93 || new Set(value.dates).size !== value.dates.length) throw new Error('Choose one or more different dates.');
  var now = new Date();
  var min = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1)).toISOString().slice(0, 10);
  var max = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 3, 2)).toISOString().slice(0, 10);
  var plans = {};
  value.dates.forEach(function(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day || day < min || day >= max) throw new Error('One of your dates is outside the available calendar.');
    var p = value.plans && value.plans[day];
    if (!p || foods.indexOf(p.food) < 0 || activities.indexOf(p.activity) < 0) throw new Error('Choose food and an activity for every day.');
    plans[day] = { food: p.food, activity: p.activity };
  });
  return { name: value.name.trim(), contact: value.contact.trim(), method: value.method, note: value.note.trim(), dates: value.dates.slice().sort(), plans: plans };
}
