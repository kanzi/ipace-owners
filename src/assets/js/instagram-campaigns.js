(function () {
  'use strict';

  function authHeaders(headers) {
    return window.ipaceAuthHeaders ? window.ipaceAuthHeaders(headers) : headers;
  }

  async function request(path, body) {
    var user = window.firebase && window.firebase.auth().currentUser;
    if (!user) throw new Error('Sign in as an administrator first.');
    var token = await user.getIdToken();
    var response = await fetch(path, {
      method: 'POST',
      headers: authHeaders({
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(body)
    });
    var data = await response.json();
    if (!response.ok) {
      var error = new Error(data.error || 'The Instagram campaign request failed.');
      error.traceId = data.traceId || response.headers.get('X-Trace-Id');
      throw error;
    }
    return data;
  }

  function initialise(root) {
    var generateForm = root.querySelector('[data-veo-generate]');
    var generatePrompt = root.querySelector('[data-veo-prompt]');
    var model = root.querySelector('[data-veo-model]');
    var duration = root.querySelector('[data-veo-duration]');
    var download = root.querySelector('[data-veo-download]');
    var generateConfirm = root.querySelector('[data-veo-confirm]');
    var generateButton = root.querySelector('[data-veo-generate-button]');
    var generateStatus = root.querySelector('[data-veo-status]');
    var generateResult = root.querySelector('[data-veo-result]');
    var generateJobID = root.querySelector('[data-veo-job-id]');
    var generateVideo = root.querySelector('[data-veo-video]');
    var draftForm = root.querySelector('[data-instagram-draft]');
    var publishForm = root.querySelector('[data-instagram-publish]');
    var name = root.querySelector('[data-instagram-name]');
    var mediaPath = root.querySelector('[data-instagram-media-path]');
    var selectedVideo = root.querySelector('[data-instagram-approved-reel]');
    var selectedFigure = selectedVideo.closest('figure');
    var selectedTitle = selectedFigure.querySelector('strong');
    var caption = root.querySelector('[data-instagram-caption]');
    var mediaReviewed = root.querySelector('[data-instagram-media-reviewed]');
    var count = root.querySelector('[data-instagram-caption-count]');
    var previewButton = root.querySelector('[data-instagram-preview-button]');
    var preview = root.querySelector('[data-instagram-preview]');
    var previewVideo = root.querySelector('[data-instagram-video]');
    var previewCaption = root.querySelector('[data-instagram-caption-preview]');
    var campaignID = root.querySelector('[data-instagram-campaign-id]');
    var confirm = root.querySelector('[data-instagram-confirm]');
    var confirmHint = root.querySelector('[data-instagram-confirm-hint]');
    var publishButton = root.querySelector('[data-instagram-publish-button]');
    var status = root.querySelector('[data-instagram-status]');
    var historyList = root.querySelector('[data-instagram-history-list]');
    var historyStatus = root.querySelector('[data-instagram-history-status]');
    var historyRefresh = root.querySelector('[data-instagram-history-refresh]');
    var newButton = root.querySelector('[data-instagram-new]');
    var workspaceTitle = root.querySelector('[data-instagram-workspace-title]');
    var saveButtons = root.querySelectorAll('[data-instagram-save]');
    var saveMessages = root.querySelectorAll('[data-instagram-save-status]');
    var renew = root.querySelector('[data-instagram-renew]');
    var busy = false;
    var generating = false;
    var historySequence = 0;
    var current = null;
    var savedCampaignID = '';
    var sourceCampaignID = '';
    var generationTimer = null;
    var generationStorageKey = 'ipace-instagram-veo-job';
    var defaultMediaPath = '/i-pace-owners-insta-launch-with-text.mp4';

    function draft() {
      return {
        campaignId: savedCampaignID,
        sourceCampaignId: sourceCampaignID,
        name: name.value,
        prompt: generatePrompt.value,
        modelId: model.value,
        durationSeconds: Number(duration.value),
        mediaPath: mediaPath.value,
        caption: caption.value,
        mediaReviewed: mediaReviewed.checked
      };
    }
    function savedMessage(message) {
      saveMessages.forEach(function (item) { item.textContent = message; });
    }

    function privateMedia(path) {
      var match = /^\/api\/instagram-media\/(veo-[a-f0-9]{24})\/([A-Za-z0-9_-]{40,60})\.mp4$/.exec(path);
      if (!match) return null;
      return { jobId: match[1], path: '/api/instagram-media/' + match[1] + '/' + match[2] + '.mp4' };
    }

    function privateJob() {
      var media = privateMedia(mediaPath.value);
      return media && media.jobId;
    }

    function setBusy(value) {
      busy = value;
      model.disabled = duration.disabled = busy || generating;
      previewButton.disabled = value || duration.disabled;
      [name, caption, mediaPath, mediaReviewed, generatePrompt, generateConfirm].forEach(function (field) { field.disabled = value; });
      generateForm.querySelectorAll('[data-veo-context]').forEach(function (button) { button.disabled = value; });

      generateButton.disabled = value || duration.disabled;
      renew.disabled = value || generating;
      newButton.disabled = value || duration.disabled;
      saveButtons.forEach(function (button) { button.disabled = value || duration.disabled; });
      historyList.querySelectorAll('button').forEach(function (button) { button.disabled = value || duration.disabled; });
    }

    function updateSelectedVideo() {
      var path = mediaPath.value.trim();
      var available = /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(mp4|mov)$/i.test(path) && !path.startsWith('/api/');
      selectedFigure.hidden = !available;
      path = available ? encodeURI(path) : '';
      if (path === (selectedVideo.getAttribute('src') || '')) return;
      selectedVideo.pause();
      if (path) selectedVideo.src = path;
      else selectedVideo.removeAttribute('src');
      selectedVideo.load();
      selectedTitle.textContent = path === defaultMediaPath ? 'Approved launch Reel' : 'Selected Reel';
    }

    function invalidate() {
      updateSelectedVideo();
      savedMessage('');
      renew.hidden = !privateJob();
      previewVideo.pause();
      current = null;
      preview.hidden = true;
      confirm.value = '';
      confirm.disabled = true;
      publishButton.disabled = true;
      confirmHint.textContent = 'Validate the draft first.';
    }
    function updateCount() { count.textContent = caption.value.length; }
    caption.addEventListener('input', function () { updateCount(); invalidate(); });
    name.addEventListener('input', invalidate);
    mediaPath.addEventListener('input', function () { mediaReviewed.checked = false; invalidate(); });
    mediaReviewed.addEventListener('change', invalidate);
    updateCount();

    function addStat(container, label, value) {
      var item = document.createElement('span');
      item.className = 'email-campaign-history__stat';
      item.textContent = label + ': ' + value;
      container.appendChild(item);
    }

    function campaignDate(value) {
      if (!value) return '';
      var date = new Date(value);
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
    }

    function resetGeneration(campaign) {
      generatePrompt.value = campaign.prompt || '';
      model.value = campaign.modelId || model.options[0].value;
      duration.value = String(campaign.durationSeconds || 8);
      generateConfirm.value = '';
      generateVideo.pause();
      generateVideo.removeAttribute('src');
      generateVideo.load();
      generateResult.hidden = true;
      generateStatus.textContent = 'No generation job is running.';
      download.hidden = true;
      download.removeAttribute('href');
      var media = privateMedia(campaign.mediaPath);
      if (media) {
        generateResult.hidden = false;
        generateJobID.textContent = media.jobId;
        generateVideo.src = media.path;
        generateVideo.hidden = false;
        download.href = media.path;
        download.hidden = false;
        generateStatus.textContent = 'If the link has expired, renew it in Step 2.';
      }
    }

    function openCampaign(campaign, clone) {
      savedCampaignID = clone ? '' : campaign.campaignId;
      sourceCampaignID = clone ? campaign.campaignId : (campaign.sourceCampaignId || '');
      name.value = clone ? campaign.name + ' repost' : campaign.name;
      mediaPath.value = campaign.mediaPath;
      caption.value = campaign.caption;
      resetGeneration(campaign);
      mediaReviewed.checked = false;
      workspaceTitle.textContent = clone ? 'Edit and repost “' + campaign.name + '”' : 'Edit “' + campaign.name + '”';
      updateCount();
      invalidate();
      status.textContent = clone ? 'A new campaign will be saved; the original remains unchanged.' : 'Draft loaded. Preview it again before publishing.';
      document.getElementById('instagram-workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function renderHistory(history) {
      historyList.replaceChildren();
      var campaigns = (history.campaigns || []).slice().sort(function (a, b) {
        return Number(b.status === 'draft') - Number(a.status === 'draft');
      });
      if (!campaigns.length) {
        var empty = document.createElement('p');
        empty.textContent = 'No Instagram campaigns have been saved yet.';
        historyList.appendChild(empty);
      }
      campaigns.forEach(function (campaign) {
        var item = document.createElement('article');
        item.className = 'email-campaign-history__item';
        var title = document.createElement('h3');
        title.textContent = campaign.name || 'Instagram campaign';
        var meta = document.createElement('p');
        meta.className = 'form-hint';
        meta.textContent = campaign.status + (campaign.updatedAt ? ' · updated ' + campaignDate(campaign.updatedAt) : '');
        var stats = document.createElement('div');
        stats.className = 'email-campaign-history__stats';
        if (campaign.insights && campaign.insights.available) {
          addStat(stats, 'Views', campaign.insights.views);
          addStat(stats, 'Reach', campaign.insights.reach);
          addStat(stats, 'Interactions', campaign.insights.totalInteractions);
        } else if (campaign.status === 'published') {
          addStat(stats, 'Insights', history.insightsConfigured ? 'not available yet' : 'not configured');
        }
        var action = document.createElement('button');
        action.type = 'button';
        action.disabled = busy || duration.disabled;
        action.className = 'btn btn--secondary';
        action.textContent = campaign.status === 'draft' ? 'Edit draft' : 'Edit and repost';
        action.addEventListener('click', function () { openCampaign(campaign, campaign.status !== 'draft'); });
        item.append(title, meta, stats, action);
        historyList.appendChild(item);
      });
      historyStatus.textContent = campaigns.length + (campaigns.length === 1 ? ' campaign loaded.' : ' campaigns loaded.');
    }

    async function loadHistory() {
      var sequence = ++historySequence;
      historyRefresh.disabled = true;
      historyStatus.textContent = 'Loading Instagram campaign history…';
      try {
        var history = await request(root.getAttribute('data-history-endpoint'), {});
        if (sequence !== historySequence) return;
        renderHistory(history);
      } catch (error) {
        if (sequence !== historySequence) return;
        historyStatus.textContent = error.message;
        if (error.traceId) window.ipaceErrorPanel(historyStatus, error.message, error.traceId);
      }
      historyRefresh.disabled = false;
    }

    function createNew() {
      savedCampaignID = '';
      sourceCampaignID = '';
      current = null;
      name.value = '';
      mediaPath.value = defaultMediaPath;
      caption.value = '';
      resetGeneration({});
      updateCount();
      mediaReviewed.checked = false;
      workspaceTitle.textContent = 'Create an Instagram campaign';
      invalidate();
      status.textContent = 'New campaign ready.';
      document.getElementById('instagram-workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    historyRefresh.addEventListener('click', loadHistory);
    newButton.addEventListener('click', createNew);

    saveButtons.forEach(function (button) {
      button.addEventListener('click', async function () {
        if (busy || duration.disabled) return;
        invalidate();
        setBusy(true);
        mediaReviewed.checked = false;
        generateConfirm.value = '';
        var input = draft();
        savedMessage('Saving…');
        try {
          var saved = await request(root.getAttribute('data-preview-endpoint'), Object.assign({ saveOnly: true }, input));
          savedCampaignID = saved.campaignId;
          if (!name.value.trim()) name.value = saved.name;
          workspaceTitle.textContent = 'Edit “' + saved.name + '”';
          savedMessage('Draft saved.');
          status.textContent = 'Preview again before publishing.';
          loadHistory();
        } catch (error) {
          savedMessage(error.message);
        } finally {
          setBusy(false);
        }
      });
    });

    renew.addEventListener('click', async function () {
      var jobId = privateJob();
      if (!jobId || busy || duration.disabled) return;
      invalidate();
      setBusy(true);
      try {
        var result = await request(root.getAttribute('data-generation-status-endpoint'), { jobId: jobId, restoreOnly: true });
        if (privateJob() === jobId) {
          renderGeneration(result);
          savedMessage('Link renewed. Save the draft to keep it.');
        }
      } catch (error) { savedMessage(error.message); }
      finally { setBusy(false); }
    });

    function requestID() {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
      return String(Date.now()) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }

    generateForm.querySelectorAll('[data-veo-context]').forEach(function (button) {
      button.addEventListener('click', function () {
        var detail = button.getAttribute('data-veo-context');
        var text = generatePrompt.value;
        if (!text.includes(detail)) {
          var next = text ? text + '\n\n' + detail : detail;
          if (next.length > generatePrompt.maxLength) {
            generateStatus.textContent = 'Shorten the prompt before adding these details.';
            return;
          }
          generatePrompt.value = next;
          invalidate();
          generateConfirm.value = '';
        }
        generatePrompt.focus();
      });
    });
    model.addEventListener('change', function () { generateConfirm.value = ''; invalidate(); });
    duration.addEventListener('change', function () { generateConfirm.value = ''; invalidate(); });
    generatePrompt.addEventListener('input', function () { generateConfirm.value = ''; invalidate(); });

    function rememberJob(jobID) {
      try { window.localStorage.setItem(generationStorageKey, jobID); } catch { /* storage is optional */ }
    }

    function forgetJob() {
      try { window.localStorage.removeItem(generationStorageKey); } catch { /* storage is optional */ }
    }

    function lockGenerationOptions(locked) {
      generating = locked;
      setBusy(busy);
    }

    function renderGeneration(result) {
      generateVideo.hidden = true;
      download.hidden = true;
      download.removeAttribute('href');
      if (generating && result.durationSeconds) duration.value = String(result.durationSeconds);
      if (generating && result.modelId) model.value = result.modelId;
      lockGenerationOptions(result.status !== 'completed' && result.status !== 'failed');
      generateJobID.textContent = result.jobId;
      generateResult.hidden = false;
      generateStatus.textContent = result.message;
      rememberJob(result.jobId);
      if (result.status === 'completed' && result.mediaPath) {
        if (generationTimer) window.clearTimeout(generationTimer);
        generationTimer = null;
        generateVideo.src = result.mediaPath;
        generateVideo.hidden = false;
        download.href = result.mediaPath;
        download.hidden = false;
        mediaPath.value = result.mediaPath;
        mediaReviewed.checked = false;
        invalidate();
        generateButton.disabled = false;
        forgetJob();
        return;
      }
      if (result.status === 'failed') {
        generateStatus.textContent += ' The selected video has not changed.';
        generateButton.disabled = false;
        forgetJob();
        return;
      }
      generationTimer = window.setTimeout(function () { pollGeneration(result.jobId); }, 15000);
    }

    async function pollGeneration(jobID) {
      try {
        renderGeneration(await request(root.getAttribute('data-generation-status-endpoint'), { jobId: jobID }));
      } catch (error) {
        window.ipaceErrorPanel(generateStatus, error.message + ' Retrying shortly…', error.traceId);
        generationTimer = window.setTimeout(function () { pollGeneration(jobID); }, 15000);
      }
    }

    generateForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy || generating) return;
      invalidate();
      mediaReviewed.checked = false;
      lockGenerationOptions(true);
      generateResult.hidden = true;
      generateVideo.pause();
      generateStatus.textContent = 'Submitting the billable Veo generation job…';
      try {
        var result = await request(root.getAttribute('data-generate-endpoint'), {
          requestId: requestID(),
          prompt: generatePrompt.value,
          modelId: model.value,
          durationSeconds: Number(duration.value),
          confirmation: generateConfirm.value
        });
        generateConfirm.value = '';
        renderGeneration(result);
      } catch (error) {
        generateStatus.textContent = error.message;
        lockGenerationOptions(false);
        generateButton.disabled = false;
        if (window.ipaceErrorPanel) window.ipaceErrorPanel(generateStatus, error.message, error.traceId);
      }
    });

    try {
      var rememberedJob = window.localStorage.getItem(generationStorageKey);
      if (rememberedJob) {
        generateButton.disabled = true;
        lockGenerationOptions(true);
        generateStatus.textContent = 'Restoring the previous Veo generation job…';
        pollGeneration(rememberedJob);
      }
    } catch { /* storage is optional */ }

    draftForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy || duration.disabled) return;
      invalidate();
      setBusy(true);
      var input = draft();
      status.textContent = 'Validating the draft…';
      try {
        current = await request(root.getAttribute('data-preview-endpoint'), input);
        savedCampaignID = current.campaignId;
        sourceCampaignID = current.sourceCampaignId || sourceCampaignID;
        previewVideo.src = current.mediaPath;
        previewCaption.textContent = current.caption;
        campaignID.textContent = current.campaignId;
        preview.hidden = false;
        confirm.disabled = !current.configured;
        publishButton.disabled = !current.configured;
        confirmHint.textContent = current.configured ? 'Type “' + current.confirmation + '” exactly.' : 'Instagram publishing credentials must be configured before this draft can be published.';
        status.textContent = current.configured ? 'Preview complete. Nothing has been published.' : 'Preview complete, but Instagram publishing is not configured on this environment.';
        loadHistory();
      } catch (error) {
        invalidate();
        window.ipaceErrorPanel(status, error.message, error.traceId);
      }
      setBusy(false);
    });

    publishForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!current || busy || duration.disabled) return;
      setBusy(true);
      publishButton.disabled = true;
      status.textContent = 'Uploading, processing and publishing the Reel…';
      try {
        var result = await request(root.getAttribute('data-publish-endpoint'), {
          campaignId: current.campaignId,
          name: current.name,
          mediaPath: current.mediaPath,
          caption: current.caption,
          mediaReviewed: true,
          confirmation: confirm.value
        });
        confirm.value = '';
        confirm.disabled = true;
        sourceCampaignID = savedCampaignID;
        savedCampaignID = '';
        invalidate();
        mediaReviewed.checked = false;
        workspaceTitle.textContent = 'Create a repost';
        status.textContent = 'Published successfully as Instagram media ' + result.mediaId + '.';
        loadHistory();
      } catch (error) {
        window.ipaceErrorPanel(status, error.message, error.traceId);
        publishButton.disabled = !current.configured;
      }
      setBusy(false);
    });

    document.addEventListener('admin:data', loadHistory);
    if (window.firebase && window.firebase.auth().currentUser) loadHistory();
  }

  document.querySelectorAll('[data-instagram-campaign]').forEach(initialise);
}());
