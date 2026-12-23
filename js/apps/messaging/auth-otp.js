/* Zashi Messaging: Gmail sign-up with a 6-digit email code */

const GC_REQUIRED_EMAIL_SUFFIX = '@gmail.com';
let gcPendingSignup = null;

function gcSetupOtpUi(win) {
    const passInput = win?.querySelector('#gc-reg-pass');
    const form = win?.querySelector('#gc-register-form');
    if (!passInput || !form || win.querySelector('#gc-reg-email')) return;

    const group = document.createElement('div');
    group.className = 'gc-setup-group';
    group.innerHTML = `
        <label class="gc-setup-label">Gmail</label>
        <input type="email" id="gc-reg-email" class="gc-setup-input" placeholder="you@gmail.com" autocomplete="email">`;
    passInput.closest('.gc-setup-group').before(group);

    const step = document.createElement('div');
    step.className = 'gc-otp-step';
    step.hidden = true;
    step.innerHTML = `
        <p class="gc-otp-hint"></p>
        <input type="text" id="gc-otp-code" class="gc-setup-input gc-otp-input" inputmode="numeric"
            autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="6-digit code">
        <button type="button" class="gc-btn-primary" data-otp="verify">Verify code</button>
        <button type="button" class="gc-btn-cancel" data-otp="resend">Send a new code</button>
        <button type="button" class="gc-btn-cancel" data-otp="back">Back</button>`;
    form.after(step);

    const code = step.querySelector('#gc-otp-code');
    code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); });
    code.addEventListener('keydown', event => { if (event.key === 'Enter') gcVerifyOtp(); });
    step.querySelector('[data-otp="verify"]').onclick = gcVerifyOtp;
    step.querySelector('[data-otp="resend"]').onclick = gcResendOtp;
    step.querySelector('[data-otp="back"]').onclick = () => gcShowOtpStep(false);
}

function gcShowOtpStep(show) {
    const form = gcWin.querySelector('#gc-register-form');
    const step = gcWin.querySelector('.gc-otp-step');
    if (!form || !step) return;
    form.hidden = show;
    step.hidden = !show;
    if (show) {
        step.querySelector('.gc-otp-hint').textContent = `Enter the 6-digit code sent to ${gcPendingSignup.email}. Check Spam too.`;
        step.querySelector('#gc-otp-code').value = '';
        step.querySelector('#gc-otp-code').focus();
    }
}

async function gcRegister() {
    if (!sbClient) return gcNotifyError('The chat backend is not ready.');
    const value = id => gcWin.querySelector(id)?.value.trim() || '';
    const validation = gcValidateSafeName(value('#gc-reg-user'), 'Username');
    const username = validation.normalized;
    const email = value('#gc-reg-email').toLowerCase();
    const password = value('#gc-reg-pass');

    if (!username || !email || !password) return gcNotifyError('Fill in username, Gmail and password.');
    if (validation.error) return gcNotifyError(validation.error);
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || !email.endsWith(GC_REQUIRED_EMAIL_SUFFIX)) {
        return gcNotifyError('Enter a Gmail address.');
    }
    if (password.length < 6) return gcNotifyError('Password must be at least 6 characters.');
    if (password !== value('#gc-reg-confirm')) return gcNotifyError('Passwords do not match.');

    const { data, error } = await sbClient.auth.signUp({ email, password, options: { data: { username } } });
    if (error) {
        gcDebugError('Sign up error:', error);
        return gcNotifyError(/database error/i.test(error.message)
            ? 'Could not create the account. The username may already be taken.'
            : `Could not create the account: ${error.message}`);
    }
    /* Supabase hides existing accounts by returning a user with no identities */
    if (data.user && !data.user.identities?.length) return gcNotifyError('This Gmail is already registered.');
    gcPendingSignup = { email, username, password };
    if (data.session) return gcFinishSignIn(data.user.id, true);
    gcShowOtpStep(true);
}

async function gcVerifyOtp() {
    const token = gcWin.querySelector('#gc-otp-code')?.value || '';
    if (!gcPendingSignup) return gcShowOtpStep(false);
    if (!/^\d{6}$/.test(token)) return gcNotifyError('Enter all 6 digits.');
    const { data, error } = await sbClient.auth.verifyOtp({ email: gcPendingSignup.email, token, type: 'signup' });
    if (error) return gcNotifyError('Wrong or expired code.');
    await gcFinishSignIn(data.user.id, true);
}

async function gcResendOtp() {
    if (!gcPendingSignup) return gcShowOtpStep(false);
    const { error } = await sbClient.auth.resend({ type: 'signup', email: gcPendingSignup.email });
    if (error) return gcNotifyError(error.message);
    showNotification('Zashi Messaging', 'A new code was sent.');
}

async function gcLogin() {
    if (!sbClient) return gcNotifyError('The chat backend is not ready.');
    const typed = gcWin.querySelector('#gc-login-user')?.value.trim() || '';
    const password = gcWin.querySelector('#gc-login-pass')?.value.trim() || '';
    if (!typed || !password) return;

    let email = typed.toLowerCase();
    if (!typed.includes('@')) {
        const { data, error } = await sbClient.rpc('gc_login_email', { p_username: typed, p_password: password });
        if (error) return gcNotifyError('Database connection error.');
        if (!data) return gcNotifyError('Wrong username or password, or too many attempts. Try again in 15 minutes.');
        email = data;
    }

    const { data: auth, error } = await sbClient.auth.signInWithPassword({ email, password });
    if (error && /not confirmed/i.test(error.message)) {
        gcPendingSignup = { email, username: typed, password };
        gcToggleAuth(true);
        gcShowOtpStep(true);
        return gcResendOtp();
    }
    if (error) return gcNotifyError('Wrong username or password.');
    gcPendingSignup = { email, username: typed, password };
    await gcFinishSignIn(auth.user.id, false);
}

async function gcFinishSignIn(userId, isNew) {
    const { data, error } = await sbClient.from(GC_TABLES.users).select('*').eq('id', userId).single();
    if (error) return gcNotifyError(gcFormatSupabaseError(error, GC_TABLES.users));
    if (isNew) await gcCreateWelcomeNoticeForUser(data.id, data.username);
    gcSetUserSession(data.username, data.id, data.color, data.avatar_url, data.cover_url, data.bio, data.is_admin, data.muted_until, data.warnings_count, data.global_chat_banned);
    const password = gcPendingSignup?.password;
    gcPendingSignup = null;
    gcShowOtpStep(false);
    gcHideSetup(gcWin);
    gcStartApp(gcWin);
    if (password) gcSaveCredentialToBrowser(data.username, password);
}
