import React from "react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "./DarkModeToggle";
import LanguageDropdown from "./LanguageDropdown";
import './LandingPage.css';

import { login } from '../api/auth';
import { useAuth } from "../context/AuthContext";
import { resolveHomeRoute } from "../utils/authRouting";
import CogniSphereIconDark from '../assets/cognisphere-icon-white.png';
import CogniSphereIconLight from '../assets/cognisphere-icon-black.png';

function LandingPage() {
  const navigate = useNavigate();
  const { login: contextLogin } = useAuth();
  const { t } = useTranslation();

  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [theme, setTheme] = useState("light");

  useEffect(() => {
    const currentTheme = document.querySelector("body").getAttribute("data-theme");
    setTheme(currentTheme);

    // Listen for future theme changes if toggle affects body dynamically
    const observer = new MutationObserver(() => {
      const updatedTheme = document.querySelector("body").getAttribute("data-theme");
      setTheme(updatedTheme);
    });

    observer.observe(document.querySelector("body"), {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => observer.disconnect();
  }, []);

  // Set icon to appropriate theme version
  const iconSrc = theme === "dark"
    ? CogniSphereIconDark
    : CogniSphereIconLight;

  const handleLogin = async () => {
    if (!userName || !password) {
      setError(t("common.required"));
      return;
    }
    setError("");

    try {
      const response = await login(userName, password);
      
      if (response.data && response.data.idToken) {
        const idToken = response.data.idToken;
        const {
          is_primary,
          is_support,
          account_type,
          active_role,
          first_name,
          last_name,
          id,
          uid,
        } = response.data;

        const nextUser = {
          is_primary,
          is_support,
          account_type,
          active_role,
          first_name,
          last_name,
          id: id ?? uid,
          uid: uid ?? id,
        };

        contextLogin(idToken, nextUser);
        setIsLoading(true);
        setTimeout(() => {
          navigate(resolveHomeRoute(nextUser));
        }, 2000);
      }

    } catch (error) {
      if (error.response && error.response.data && error.response.data.message) {
        setError(`${t("landing.loginFailed")} ${error.response.data.message}`);
      } else if (error.request) {
         setError(t("landing.noResponse"));
      }
      else {
        setError(t("landing.errorOccurred"));
      }
      console.error("Login API error:", error);
      setIsLoading(false); // Reset loading state on error
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      handleLogin();
    }
  };

  return (
    <div className="container">
      <div className="left-side">
        <img src={iconSrc} alt="CogniSphere Icon" className="landing-page-icon" />
        <h1 className="landing-page-title">CogniSphere</h1>
        <div className="theme-toggle">
          <DarkModeToggle />
          <LanguageDropdown />
        </div>
      </div>
      <div className="right-side">
        <div className="login-box">
          <div className="welcome-back">{t("landing.welcomeBack")}</div>

          {isLoading ? (
            <p className="loading-text">{t("landing.loggingIn")}</p>
          ) : (
            <>
              <input
                type="email"
                placeholder={t("common.email")}
                className="login-input"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                onKeyDown={handleKeyDown}
              />

              <input
                type="password"
                placeholder={t("common.password")}
                className="login-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={handleKeyDown}
              />

              {error && <p className="error-text">{error}</p>}

              <button className="login-btn" onClick={handleLogin}>{t("common.login")}</button>
            </>
          )}

          <hr />
          <p className="or-text">{t("common.or")}</p>
          <button className="create-account-btn" onClick={() => navigate("/createAccount")}>
            {t("common.createAccount")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LandingPage;
