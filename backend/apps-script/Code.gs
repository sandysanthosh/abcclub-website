// ABC Club / STARWALT — signed server-to-server notification only.
const ABC_RECIPIENT = 'starwaltcompany@gmail.com';
const ABC_SECRET_PROPERTY = 'ABC_MAIL_HMAC';
const ABC_CONSENT_VERSION = 'abc-starwalt-v1';
const ABC_SENT_PREFIX = 'abc_sent_';

function verifySetup() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== ABC_RECIPIENT) {
    throw new Error('Run this in the STARWALT Google account.');
  }
  const key = PropertiesService.getScriptProperties().getProperty(ABC_SECRET_PROPERTY);
  if (!key || !/^[a-f0-9]{64}$/i.test(key)) throw new Error('Missing or invalid ABC_MAIL_HMAC script property.');
  console.log('Configured. Remaining daily mail recipients: ' + MailApp.getRemainingDailyQuota());
}

function doGet() {
  return jsonResponse_({service: 'ABC Club mail relay', method: 'POST'});
}

function doPost(e) {
  let lock;
  try {
    const raw = e && e.postData && e.postData.contents;
    if (typeof raw !== 'string' || raw.length > 12000) return jsonResponse_({ok:false, error:'invalid_request'});
    const envelope = JSON.parse(raw);
    const timestamp = envelope.timestamp;
    if (!Number.isInteger(timestamp) || Math.abs(Date.now()/1000 - timestamp) > 300 ||
        typeof envelope.payload !== 'string' || typeof envelope.signature !== 'string' ||
        !/^[a-f0-9]{64}$/.test(envelope.signature)) {
      return jsonResponse_({ok:false,error:'invalid_request'});
    }
    const props = PropertiesService.getScriptProperties();
    const secret = props.getProperty(ABC_SECRET_PROPERTY);
    if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) return jsonResponse_({ok:false,error:'not_configured'});
    const expected = Utilities.computeHmacSha256Signature(
      timestamp + '.' + envelope.payload, secret, Utilities.Charset.UTF_8
    ).map(function(b){return ('0'+(b & 255).toString(16)).slice(-2);}).join('');
    if (!constantTimeEqual_(expected, envelope.signature)) return jsonResponse_({ok:false,error:'unauthorized'});
    const r = JSON.parse(envelope.payload);
    if (!r || typeof r.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(r.id) ||
        r.consent_version !== ABC_CONSENT_VERSION || !r.consent_at) {
      return jsonResponse_({ok:false,error:'invalid_record'});
    }
    const age = Number(r.age);
    if (!Number.isInteger(age) || age < 18 || age > 34) return jsonResponse_({ok:false,error:'invalid_age'});
    const fields = [
      ['Submission ID',r.id],['Submitted at (UTC)',r.created_at],['Full name',r.full_name],
      ['Age',age],['Mobile',r.mobile],['Email',r.email],['City',r.city],
      ['Business / profession',r.profession],['Company',r.company],['Industry',r.industry],
      ['Years in business',r.years_in_business],['Consent recorded (UTC)',r.consent_at]
    ];
    const lines = fields.map(function(pair){
      const val = String(pair[1] == null ? '' : pair[1]);
      if (val.length > 300 || /[\r\n\u0000]/.test(val)) throw new Error('invalid_field');
      return pair[0] + ': ' + val;
    });
    lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return jsonResponse_({ok:false,error:'busy'});
    const marker = ABC_SENT_PREFIX + r.id.toLowerCase();
    if (props.getProperty(marker)) return jsonResponse_({ok:true,id:r.id,alreadySent:true});
    if (MailApp.getRemainingDailyQuota() < 1) return jsonResponse_({ok:false,error:'quota'});
    MailApp.sendEmail({
      to: ABC_RECIPIENT,
      subject: '[ABC Club] Membership submission ' + r.id,
      body: 'ABC Club received a new consented membership enquiry.\n\n' +
        lines.join('\n') + '\n\nThis is an internal STARWALT intake notification.',
      name: 'ABC Club / STARWALT'
    });
    props.setProperty(marker, String(Date.now()));
    // Keep a bounded fourteen-day send-marker history; the database tracks permanent delivery.
    const cutoff = Date.now() - 14*24*60*60*1000;
    const all = props.getProperties();
    Object.keys(all).forEach(function(k){
      if(k.indexOf(ABC_SENT_PREFIX)===0 && Number(all[k])<cutoff) props.deleteProperty(k);
    });
    return jsonResponse_({ok:true,id:r.id});
  } catch (err) {
    // Never disclose request contents, credentials, or applicant data in errors.
    return jsonResponse_({ok:false,error:'delivery_failed'});
  } finally {
    if(lock && lock.hasLock()) lock.releaseLock();
  }
}
function constantTimeEqual_(a,b) {
  if(a.length!==b.length)return false;
  let difference=0;
  for(let i=0;i<a.length;i++)difference |= a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
}
function jsonResponse_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
