const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');

test('mailboxes stay private until independently enabled', () => {
  for (const support of ['true', 'false']) {
    for (const privacy of ['true', 'false']) {
      const result = execFileSync(process.execPath, ['-p', 'JSON.stringify(require("./src/_data/mailboxes"))'], {
        env: {...process.env, SUPPORT_INBOX_READY: support, PRIVACY_INBOX_READY: privacy}
      });
      assert.deepEqual(JSON.parse(result), {
        support: (support === 'true' ? 'support' : 'contact') + '@ipace-owners.org',
        privacy: (privacy === 'true' ? 'dataprotection' : 'contact') + '@ipace-owners.org'
      });
    }
  }
});
