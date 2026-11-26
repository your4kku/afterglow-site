"use strict";

const loginForm = document.querySelector("#login-form");
const settingsForm = document.querySelector("#settings-form");
const statusMessage = document.querySelector("#admin-status");
const accountEmail = document.querySelector("#account-email");
const logoutButton = document.querySelector("#logout-button");
const config = window.AFTERGLOW_CONFIG || {};

function setStatus(message) {
  statusMessage.textContent = message;
}

function setBusy(form, busy) {
  for (const control of form.querySelectorAll("button, input, select")) {
    control.disabled = busy;
  }
}

if (!config.supabaseUrl || !config.supabaseAnonKey) {
  setStatus("Admin setup is incomplete. Add your Supabase project URL and public anon/publishable key to config.js.");
} else if (!window.supabase?.createClient) {
  setStatus("The Supabase client could not load. Check your internet connection and reload this page.");
} else {
  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);

  async function showOwnerSettings(session) {
    setStatus("Verifying owner access…");
    const { data: isAdmin, error } = await client.rpc("is_site_admin");
    if (error) {
      await client.auth.signOut();
      loginForm.hidden = false;
      settingsForm.hidden = true;
      setStatus(`Owner access could not be verified: ${error.message}`);
      return;
    }
    if (isAdmin !== true) {
      await client.auth.signOut();
      loginForm.hidden = false;
      settingsForm.hidden = true;
      setStatus("This account is not authorized to edit the site.");
      return;
    }

    accountEmail.textContent = session.user.email || "owner";
    loginForm.hidden = true;
    settingsForm.hidden = false;
    await loadSettings();
  }

  async function loadSettings() {
    setStatus("Loading saved site settings…");
    const { data, error } = await client
      .from("site_settings")
      .select("display_name, track_choice, instagram_handle, github_handle")
      .eq("id", true)
      .single();
    if (error) {
      setStatus(`Saved settings could not be loaded: ${error.message}`);
      return;
    }
    document.querySelector("#setting-name").value = data.display_name;
    document.querySelector("#setting-track").value = data.track_choice;
    document.querySelector("#setting-instagram").value = data.instagram_handle;
    document.querySelector("#setting-github").value = data.github_handle;
    setStatus("Settings loaded. Changes are public after you save them.");
  }

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    setBusy(loginForm, true);
    setStatus("Signing in…");
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: document.querySelector("#login-email").value.trim(),
        password: document.querySelector("#login-password").value
      });
      if (error) throw error;
      await showOwnerSettings(data.session);
    } catch (error) {
      setStatus(error instanceof Error ? `Sign-in failed: ${error.message}` : "Sign-in failed. Check your account and try again.");
    } finally {
      setBusy(loginForm, false);
    }
  });

  settingsForm.addEventListener("submit", async event => {
    event.preventDefault();
    setBusy(settingsForm, true);
    setStatus("Saving…");
    const changes = {
      display_name: document.querySelector("#setting-name").value.trim(),
      track_choice: document.querySelector("#setting-track").value,
      instagram_handle: document.querySelector("#setting-instagram").value.trim().replace(/^[@/]+/, ""),
      github_handle: document.querySelector("#setting-github").value.trim().replace(/^[@/]+/, "")
    };
    try {
      const { error } = await client
        .from("site_settings")
        .update(changes)
        .eq("id", true)
        .select("display_name")
        .single();
      if (error) throw error;
      setStatus("Saved. Reload the public site to see the updated name, song, and links.");
    } catch (error) {
      setStatus(error instanceof Error ? `Changes were not saved: ${error.message}` : "Changes were not saved. Check your connection and try again.");
    } finally {
      setBusy(settingsForm, false);
    }
  });

  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    const { error } = await client.auth.signOut();
    settingsForm.hidden = true;
    loginForm.hidden = false;
    setStatus(error ? `Sign-out failed: ${error.message}` : "Signed out.");
    logoutButton.disabled = false;
  });

  void (async () => {
    loginForm.hidden = false;
    const { data, error } = await client.auth.getSession();
    if (error) {
      setStatus(`Saved sign-in could not be checked: ${error.message}`);
      return;
    }
    if (data.session) await showOwnerSettings(data.session);
    else setStatus("Sign in with the owner account provisioned in Supabase.");
  })();
}
