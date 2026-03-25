import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { getUserInfo } from "../api/auth";
import "./HomePage.css";
import DarkModeToggle from "./DarkModeToggle";
import LanguageSelector from "./LanguageSelector";
import mypageIconWhite from '../assets/mypage-icon-white.png';

function MyPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { t } = useTranslation();
  const [userInfo, setUserInfo] = useState({
    first_name: "",
    last_name: "",
    email: "",
    birthday: "",
    account_type: ""
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      navigate("/");
      return;
    }

    async function fetchUserInfo() {
      try {
        const response = await getUserInfo();
        setUserInfo(response.data);
      } catch (error) {
        console.error("Failed to fetch user info:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchUserInfo();
  }, [token, navigate]);

  if (loading) {
    return (
      <div className="hp-container">
        <div className="loading">{t("common.loading")}</div>
      </div>
    );
  }

  return (
    <div className="hp-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">{t("mypage.title")}</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate(-1)}>← Back</button>
      </nav>
      <div className="inner-box">
        <div className="profile-section">
          <div className="profile-header">
            <img src={mypageIconWhite} alt="profile icon" className="profile-icon" />
            <h2>{t("mypage.profile")}</h2>
          </div>
        </div>
        
        <div className="info-grid">
          <div className="info-item">
            <div className="info-text">{t("mypage.firstName")} {userInfo.first_name || t("common.notProvided")}</div>
          </div>
          
          <div className="info-item">
            <div className="info-text">{t("mypage.lastName")} {userInfo.last_name || t("common.notProvided")}</div>
          </div>
          
          <div className="info-item">
            <div className="info-text">{t("mypage.accountType")} {userInfo.account_type || t("common.notSpecified")}</div>
          </div>
          
          <div className="info-item">
            <div className="info-text">{t("mypage.languageSupport")}</div>
            <div className="language-selector-container">
              <LanguageSelector />
            </div>
          </div>
        </div>
        
        <div className="mypage-actions">
          <button className="hp-sub-button" onClick={() => navigate("/journal")}>
            {t("navigation.journal")}
          </button>
          <button className="hp-sub-button" onClick={() => navigate("/progress")}>
            {t("navigation.progress")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default MyPage;
