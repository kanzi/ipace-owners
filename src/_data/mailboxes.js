// Publish only monitored addresses. LiveMail receives mail independently of Resend.
const { email } = require('./site.json');
module.exports = {
  support: process.env.SUPPORT_INBOX_READY === 'true' ? 'support@ipace-owners.org' : email,
  privacy: process.env.PRIVACY_INBOX_READY === 'true' ? 'dataprotection@ipace-owners.org' : email,
};
