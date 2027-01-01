/**
 * identity.js — Firebase Authentication email-link integration.
 *
 * The product UI is passwordless. This script never opens a hosted password
 * widget; it completes Firebase email sign-in links, tracks auth state, adds ID
 * tokens to API submissions, and keeps header/account controls in sync.
 */

(function () {
	'use strict';

	var app = null;
	var auth = null;
	var adminUIRunId = 0;
	var config = window.ipaceFirebaseConfig;
	var resolveIdentityReady;
	var identityReadyPromise = new Promise(function (resolve) { resolveIdentityReady = resolve; });
	window.ipaceIdentityReady = false;
	window.ipaceIdentityReadyPromise = identityReadyPromise;
	window.ipaceIdentityUser = null;
	window.ipaceIdentityLinkCompleted = false;

	function createAuthTraceCode() {
		var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
		var values = new Uint32Array(8);
		var code = '';
		if (window.crypto && window.crypto.getRandomValues) {
			window.crypto.getRandomValues(values);
		} else {
			for (var fallbackIndex = 0; fallbackIndex < values.length; fallbackIndex += 1) {
				values[fallbackIndex] = Math.floor(Math.random() * 0xffffffff);
			}
		}
		for (var index = 0; index < values.length; index += 1) {
			code += alphabet.charAt(values[index] % alphabet.length);
		}
		return 'IP-' + code.slice(0, 4) + '-' + code.slice(4);
	}

	function authTraceCode() {
		var storageKey = 'ipaceAuthTraceCode';
		var traceFromLink = '';
		try {
			traceFromLink = new URLSearchParams(window.location.search).get('authTrace') || '';
		} catch (err) {
			console.warn('[identity.js] Could not read the sign-in support code from the email link.', err);
			traceFromLink = '';
		}
		if (/^IP-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/i.test(traceFromLink)) {
			var traceCode = traceFromLink.toUpperCase();
			try {
				window.sessionStorage.setItem(storageKey, traceCode);
			} catch (err) {
				console.warn('[identity.js] Session storage unavailable for sign-in support code.', err);
			}
			try {
				var url = new URL(window.location.href);
				url.searchParams.delete('authTrace');
				window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
			} catch (err) {
				console.warn('[identity.js] Could not remove the sign-in support code from the address bar.', err);
			}
			return traceCode;
		}
		try {
			var existing = window.sessionStorage.getItem(storageKey);
			if (existing) return existing;
			var generated = createAuthTraceCode();
			window.sessionStorage.setItem(storageKey, generated);
			return generated;
		} catch (err) {
			console.warn('[identity.js] Session storage unavailable for sign-in support code.', err);
			return createAuthTraceCode();
		}
	}

	var authTrace = authTraceCode();
	window.ipaceAuthTraceCode = authTrace;
	window.ipaceAuthTraceHeaders = function () {
		return { 'X-Ipace-Auth-Trace': authTrace };
	};
	window.ipaceAuthHeaders = function (headers) {
		return Object.assign({}, headers || {}, window.ipaceAuthTraceHeaders());
	};
	window.ipaceReportAuthDiagnostic = function (stage, outcome) {
		if (!stage || !outcome || !window.fetch) return;
		window.fetch('/api/auth-diagnostics', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-Ipace-Auth-Trace': authTrace },
			body: JSON.stringify({ traceCode: authTrace, stage: stage, outcome: outcome,
				landingPath: window.location.pathname === '/member/account/' ? '/member/account/' : undefined }),
			keepalive: true
		}).catch(function () {});
	};

	function withAuthTrace(message) {
		if (window.ipaceErrorPanel) return message;
		return message + ' If you contact us, please quote sign-in code ' + authTrace + ' and the approximate time.';
	}

	if (config && window.firebase && window.firebase.initializeApp) {
		app = window.firebase.apps && window.firebase.apps.length
			? window.firebase.app()
			: window.firebase.initializeApp(config);
		auth = app.auth();
		auth.persistenceReady = auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL).then(function () {
			window.ipaceReportAuthDiagnostic('persistence', 'ready');
		}, function (err) {
			console.warn('[identity.js] Could not set Firebase persistence.', err);
			window.ipaceReportAuthDiagnostic('persistence', 'failed');
		});
	} else if (config) {
		console.warn('[identity.js] Firebase SDK not found. Header auth UI disabled.');
	}

	var loginBtn = document.getElementById('identity-login-btn');
	var logoutBtn = document.getElementById('identity-logout-btn');
	var mobileHeaderLoginBtn = document.getElementById('identity-mobile-header-login-btn');
	var mobileLoginBtn = document.getElementById('identity-mobile-login-btn');
	var mobileLogoutBtn = document.getElementById('identity-mobile-logout-btn');
	var pendingEmailLinkUrl = auth && auth.isSignInWithEmailLink(window.location.href)
		? window.location.href
		: '';

	function setVisibility(selector, visible) {
		document.querySelectorAll(selector).forEach(function (el) {
			el.style.display = visible ? '' : 'none';
		});
	}

	function normaliseUser(user) {
		if (!user) return null;
		return {
			uid: user.uid,
			email: user.email || '',
			created_at: user.metadata && user.metadata.creationTime ? user.metadata.creationTime : '',
			firebaseUser: user
		};
	}

	function updateHeaderUI(user) {
		if (user) {
			if (loginBtn) loginBtn.style.display = 'none';
			if (logoutBtn) logoutBtn.style.display = '';
			if (mobileHeaderLoginBtn) mobileHeaderLoginBtn.style.display = 'none';
			if (mobileLoginBtn) mobileLoginBtn.style.display = 'none';
			if (mobileLogoutBtn) mobileLogoutBtn.style.display = '';
			setVisibility('[data-requires-auth]', true);
			setVisibility('[data-requires-guest]', false);
		} else {
			if (loginBtn) loginBtn.style.display = '';
			if (logoutBtn) logoutBtn.style.display = 'none';
			if (mobileHeaderLoginBtn) mobileHeaderLoginBtn.style.display = '';
			if (mobileLoginBtn) mobileLoginBtn.style.display = '';
			if (mobileLogoutBtn) mobileLogoutBtn.style.display = 'none';
			setVisibility('[data-requires-auth]', false);
			setVisibility('[data-requires-admin]', false);
			setVisibility('[data-requires-guest]', true);
		}
	}

	function updateAdminUI(user) {
		var runId = ++adminUIRunId;
		setVisibility('[data-requires-admin]', false);
		if (!user || !user.getIdTokenResult) return Promise.resolve(false);
		return user.getIdTokenResult().then(function (result) {
			if (runId !== adminUIRunId) return false;
			var claims = result && result.claims ? result.claims : {};
			var roles = Array.isArray(claims.roles) ? claims.roles : [];
			var isAdmin = claims.admin === true || roles.indexOf('admin') !== -1;
			setVisibility('[data-requires-admin]', isAdmin);
			return isAdmin;
		}).catch(function (err) {
			if (runId !== adminUIRunId) return false;
			console.warn('[identity.js] Could not read Firebase role claims.', err);
			setVisibility('[data-requires-admin]', false);
			return false;
		});
	}

	function dispatchIdentityState(name, user) {
		var normalised = normaliseUser(user);
		var wasReady = window.ipaceIdentityReady;
		window.ipaceIdentityReady = true;
		window.ipaceIdentityUser = normalised;
		if (!wasReady) resolveIdentityReady(normalised);
		document.dispatchEvent(new CustomEvent(name, {
			detail: { user: normalised }
		}));
	}

	function clearAuthQuery() {
		if (!/(mode=signIn|oobCode=|apiKey=)/.test(window.location.search)) return;
		if (window.history && window.history.replaceState) {
			window.history.replaceState(null, document.title, window.location.pathname + window.location.hash);
		}
	}

	function setAllMagicLinkStatuses(message, tone) {
		document.querySelectorAll('[data-magic-link-status]').forEach(function (status) {
			if (tone === 'error' && window.ipaceErrorPanel) window.ipaceErrorPanel(status, message);
			else status.textContent = message;
			status.style.color = tone === 'error' ? 'var(--color-danger)' : 'var(--color-text-muted)';
		});
	}

	function rememberSignInEmail(email) {
		try {
			if (email) window.localStorage.setItem('ipaceEmailForSignIn', email);
			else window.localStorage.removeItem('ipaceEmailForSignIn');
		} catch {
			// Browsers can block storage. The recipient can still confirm the address.
		}
	}

	function showEmailConfirmation(active) {
		document.querySelectorAll('[data-auth-login-gate] [data-confirm-copy]').forEach(function (element) {
			if (active) {
				element.dataset.requestCopy = element.textContent;
				element.textContent = element.dataset.confirmCopy;
			} else if (element.dataset.requestCopy) {
				element.textContent = element.dataset.requestCopy;
				delete element.dataset.requestCopy;
			}
		});
	}

	function completeEmailLinkIfNeeded() {
		if (!auth || !pendingEmailLinkUrl) {
			return Promise.resolve(false);
		}
		var email = '';
		try {
			email = window.localStorage.getItem('ipaceEmailForSignIn') || '';
		} catch {
			// Use the same confirmation step as a link opened on another device.
		}

		function signInWithEmailLink(emailAddress) {
			window.ipaceReportAuthDiagnostic('email-link-completion', 'started');
			return auth.signInWithEmailLink(emailAddress, pendingEmailLinkUrl).then(function () {
				rememberSignInEmail('');
				pendingEmailLinkUrl = '';
				window.ipaceIdentityLinkCompleted = true;
				clearAuthQuery();
				window.ipaceReportAuthDiagnostic('email-link-completion', 'completed');
				return true;
			});
		}

		email = email.trim();
		if (!email) {
			showEmailConfirmation(true);
			window.ipaceReportAuthDiagnostic('email-link-completion', 'email-required');
			return Promise.resolve(false);
		}

		return signInWithEmailLink(email).catch(function (err) {
			console.warn('[identity.js] Email-link sign-in failed.', err);
			rememberSignInEmail('');
			pendingEmailLinkUrl = '';
			window.ipaceReportAuthDiagnostic('email-link-completion', 'failed');
			setAllMagicLinkStatuses(withAuthTrace('We could not finish sign-in with that link. Request a new sign-in link using the email address that received it.'), 'error');
			clearAuthQuery();
			return false;
		});
	}

	function completePendingEmailLink(email, form, submitBtn) {
		if (!auth || !pendingEmailLinkUrl) return Promise.resolve(false);
		if (submitBtn) submitBtn.disabled = true;
		setMagicLinkStatus(form, 'Completing sign-in...', 'info');
		window.ipaceReportAuthDiagnostic('email-link-completion', 'started');
		return auth.signInWithEmailLink(email, pendingEmailLinkUrl).then(function () {
			rememberSignInEmail('');
			pendingEmailLinkUrl = '';
			showEmailConfirmation(false);
			window.ipaceIdentityLinkCompleted = true;
			clearAuthQuery();
			window.ipaceReportAuthDiagnostic('email-link-completion', 'completed');
			setMagicLinkStatus(form, 'Signed in. Loading your account...', 'info');
			return true;
		}).catch(function (err) {
			console.warn('[identity.js] Email-link sign-in failed from form.', err);
			pendingEmailLinkUrl = '';
			showEmailConfirmation(false);
			window.ipaceReportAuthDiagnostic('email-link-completion', 'failed');
			setMagicLinkStatus(form, withAuthTrace('We could not finish sign-in with that link. Request a new sign-in link using the email address that received it.'), 'error');
			clearAuthQuery();
			return false;
		}).finally(function () {
			if (submitBtn) submitBtn.disabled = false;
		});
	}

	function signOut() {
		if (!auth) return;
		auth.signOut().then(function () {
			var redirect = document.body.dataset.authRedirectOnLogout;
			if (redirect) window.location.href = redirect;
		});
	}

	if (logoutBtn) logoutBtn.addEventListener('click', signOut);
	if (mobileLogoutBtn) mobileLogoutBtn.addEventListener('click', signOut);

	function setResultVisibility(result, selector, visible) {
		if (!result) return;
		result.querySelectorAll(selector).forEach(function (el) {
			el.hidden = !visible;
		});
	}

	function setSubmissionId(result, id) {
		if (!result || !id) return;
		result.querySelectorAll('[data-database-submission-id]').forEach(function (el) {
			el.textContent = id;
		});
	}

	function setResultIcon(result, icon) {
		if (!result) return;
		result.querySelectorAll('[data-database-result-icon]').forEach(function (el) {
			el.textContent = icon;
		});
	}

	function setDatabaseErrorMessage(result, message) {
		if (!result) return;
		result.querySelectorAll('[data-database-error-message]').forEach(function (el) {
			el.textContent = message || 'We could not save the form right now.';
		});
	}

	function showDatabaseSaved(result, id) {
		setSubmissionId(result, id);
		setResultIcon(result, '✅');
		setResultVisibility(result, '[data-database-success]', true);
		setResultVisibility(result, '[data-database-error]', false);
		setResultVisibility(result, '[data-database-auth-error]', false);
		setResultVisibility(result, '[data-database-success-actions]', true);
		setResultVisibility(result, '[data-database-error-actions]', false);
	}

	function showDatabaseError(result, message) {
		setResultIcon(result, '⚠️');
		setDatabaseErrorMessage(result, message);
		setResultVisibility(result, '[data-database-success]', false);
		setResultVisibility(result, '[data-database-error]', true);
		setResultVisibility(result, '[data-database-auth-error]', false);
		setResultVisibility(result, '[data-database-success-actions]', false);
		setResultVisibility(result, '[data-database-error-actions]', true);
	}

	function showDatabaseAuthError(result) {
		setResultIcon(result, '🔒');
		setResultVisibility(result, '[data-database-success]', false);
		setResultVisibility(result, '[data-database-error]', false);
		setResultVisibility(result, '[data-database-auth-error]', true);
		setResultVisibility(result, '[data-database-success-actions]', false);
		setResultVisibility(result, '[data-database-error-actions]', true);
	}

	function showRegistrationState(result, data) {
		if (!result || !data || !('magicLinkSent' in data)) return;
		setResultVisibility(result, '[data-registration-guest]', !data.signedIn);
		setResultVisibility(result, '[data-registration-signed-in]', !!data.signedIn);
		setResultVisibility(result, '[data-registration-link-sent]', !!data.magicLinkSent && !data.signedIn);
		setResultVisibility(result, '[data-registration-error]', !data.magicLinkSent && !data.signedIn);
	}

	function formDataToObject(formData) {
		var payload = {};
		formData.forEach(function (value, key) {
			if (key === 'bot-field') return;
			if (Object.prototype.hasOwnProperty.call(payload, key)) {
				if (!Array.isArray(payload[key])) payload[key] = [payload[key]];
				payload[key].push(value);
			} else {
				payload[key] = value;
			}
		});
		return payload;
	}

	function getIdentityToken(forceRefresh) {
		if (!auth || !auth.currentUser) return Promise.resolve('');
		return auth.currentUser.getIdToken(!!forceRefresh).catch(function () { return ''; });
	}

	window.ipaceGetIdentityToken = getIdentityToken;

	function setMagicLinkStatus(form, message, tone, traceID) {
		var status = form.querySelector('[data-magic-link-status]');
		if (!status) return;
		if (tone === 'error' && window.ipaceErrorPanel && traceID !== false) {
			window.ipaceErrorPanel(status, message, traceID);
		} else status.textContent = message;
		status.style.color = tone === 'error' ? 'var(--color-danger)' : 'var(--color-text-muted)';
	}

	function initMagicLinkForms() {
		document.querySelectorAll('[data-magic-link-form]').forEach(function (form) {
			form.addEventListener('submit', function (e) {
				e.preventDefault();
				var emailInput = form.querySelector('input[name="email"]');
				var submitBtn = form.querySelector('button[type="submit"]');
				var email = emailInput ? emailInput.value.trim() : '';

				if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
					setMagicLinkStatus(form, 'Enter a valid email address.', 'error', false);
					if (emailInput) emailInput.focus();
					return;
				}

				if (pendingEmailLinkUrl) {
					completePendingEmailLink(email, form, submitBtn);
					return;
				}

				if (submitBtn) submitBtn.disabled = true;
				setMagicLinkStatus(form, 'Checking registration and requesting a sign-in link...', 'info');
				rememberSignInEmail(email);
				window.ipaceReportAuthDiagnostic('magic-link-request', 'started');

				fetch('/api/send-magic-link', {
					method: 'POST',
					headers: window.ipaceAuthHeaders({ 'Content-Type': 'application/json' }),
					body: JSON.stringify({ email: email })
				}).then(function (res) {
					return res.json().catch(function () { return {}; }).then(function (data) {
						if (!res.ok || !data.ok) {
							var failure = new Error('Could not send sign-in link');
							failure.traceId = data.traceId || (res.headers && res.headers.get('X-Trace-Id'));
							throw failure;
						}
						window.ipaceReportAuthDiagnostic('magic-link-request', 'accepted');
						setMagicLinkStatus(form, 'If this email address is registered, a secure sign-in link will be sent. You can return here after opening it.', 'info');
					});
				}).catch(function (err) {
					console.warn('[identity.js] Magic link request failed.', err);
					window.ipaceReportAuthDiagnostic('magic-link-request', 'failed');
					setMagicLinkStatus(form, withAuthTrace('We could not send a sign-in link. Please try again.'), 'error', err.traceId);
				}).finally(function () {
					if (submitBtn) submitBtn.disabled = false;
				});
			});
		});
	}

	function submitDatabaseForm(form, result) {
		if (!form || !form.matches('[data-database-submit]')) return;

		var endpoint = form.getAttribute('data-database-submit') || form.getAttribute('action');
		var requiresAuth = form.hasAttribute('data-database-requires-auth');
		var formData = new FormData(form);
		var payload = formDataToObject(formData);
		var email = payload.email || '';
		if (endpoint === '/api/submit-join') {
			try {
				var attribution = new URLSearchParams(window.location.search);
				if (window.localStorage.getItem('ipace_analytics_consent') === 'yes') {
					payload.storyId = attribution.get('story') || '';
					payload.campaign = attribution.get('campaign') || '';
					payload.readerId = window.localStorage.getItem('ipace_story_reader') || '';
				}
			} catch {
				payload.storyId = '';
				payload.campaign = '';
				payload.readerId = '';
			}
		}

		if (result && email) {
			result.querySelectorAll('[data-registration-email]').forEach(function (el) {
				el.textContent = email;
			});
		}

		getIdentityToken().then(function (token) {
			if (requiresAuth && !token) {
				showDatabaseAuthError(result);
				return;
			}

			var headers = window.ipaceAuthHeaders({ 'Content-Type': 'application/json' });
			if (token) headers.Authorization = 'Bearer ' + token;

			return fetch(endpoint, {
				method: 'POST',
				headers: headers,
				body: JSON.stringify(payload)
			}).then(function (res) {
				if (res.status === 401) {
					showDatabaseAuthError(result);
					return null;
				}
				return res.json().then(function (data) {
					if (!res.ok || !data || !data.ok) {
						throw new Error(data && data.error ? data.error : 'Database submission failed');
					}
					if (email && data.magicLinkSent && !data.signedIn) {
						rememberSignInEmail(email);
					}
					showDatabaseSaved(result, data.id);
					showRegistrationState(result, data);
					return data;
				});
			});
		}).catch(function (err) {
			console.warn('[identity.js] Database submission failed.', err);
			showDatabaseError(result, err && err.message ? err.message : '');
		});
	}

	document.addEventListener('multistep:submitted', function (e) {
		var form = e.target;
		if (!form || !form.matches('[data-database-submit]')) return;
		submitDatabaseForm(form, e.detail && e.detail.result);
	});

	if (auth) {
		auth.persistenceReady.finally(function () {
			return completeEmailLinkIfNeeded().then(function (completed) {
				window.ipaceIdentityLinkCompleted = completed;
			});
		}).finally(function () {
			auth.onIdTokenChanged(function (user) {
				window.ipaceReportAuthDiagnostic('identity-observer', user ? 'signed-in' : 'signed-out');
				updateHeaderUI(user);
				dispatchIdentityState(window.ipaceIdentityReady ? (user ? 'identity:login' : 'identity:logout') : 'identity:ready', user);
				updateAdminUI(user);

				if (user) {
					document.querySelectorAll('[data-registration-guest]').forEach(function (el) { el.hidden = true; });
					document.querySelectorAll('[data-registration-signed-in]').forEach(function (el) { el.hidden = false; });
					var redirect = document.body.dataset.authRedirectOnLogin;
					if (redirect) window.location.href = redirect;
				}
			});
		});
	} else {
		updateHeaderUI(null);
		dispatchIdentityState('identity:ready', null);
	}

	initMagicLinkForms();
})();
