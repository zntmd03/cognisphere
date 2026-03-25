import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "./HomePage.css";

import galleryIcon from '../assets/gallery-icon-black.png';
import exerciseIcon from '../assets/exercise-icon-black.png';
import friendIcon from '../assets/friend-icon-black.png';
import mypageIcon from '../assets/mypage-icon-black.png';
import { logout, getUserInfo } from "../api/auth";
import { useAuth } from "../context/AuthContext";
import { isDualRole } from "../utils/authRouting";
import DarkModeToggle from "./DarkModeToggle";

function PrimaryHomePage() {
  const navigate = useNavigate();
  const { token, user, logout: contextLogout, switchActiveRole } = useAuth();
  const { t } = useTranslation();
  const [userName, setUserName] = useState("");
  // eslint-disable-next-line no-unused-vars
  const [error, setError] = useState("");

  useEffect(() => {

    if (!token) {
      setError(t("common.error"));
      setTimeout(() => navigate("/"), 100);
      return;
    }

    async function fetchUserInfo() {
      try {
        const userInfo = await getUserInfo();
        const first_name = userInfo.data.first_name;
        setUserName(first_name);
      } catch (error) {
        console.error("Failed to fetch user info:", error);
        if (error.response && error.response.status === 401) {
          setError("Authentication failed. Please log in again.");
        } else {
          setError(t("common.error"));
        }
        setUserName(t("common.guest"));
      }
    }

    fetchUserInfo();
  }, [token, navigate, t]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Backend logout failed:", error);
    } finally {
      contextLogout();
      navigate("/");
    }
  };


  return (
    <div className="hp-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">{t("homepage.title")}</div></a>
        <div className="navbar-separator"></div>
        {isDualRole(user) && (
          <button
            type="button"
            className="role-switch-button"
            onClick={async () => {
              const ok = await switchActiveRole("support");
              if (ok) {
                navigate("/supporthomepage");
              } else {
                alert("Failed to switch role. Please try again.");
              }
            }}
          >
            Switch to Support View
          </button>
        )}
        <DarkModeToggle />
        <button className="logout-button" onClick={() => { handleLogout() }}>{t("common.logout")}</button>
      </nav >
      <div className="inner-box">
        <div className="welcome-message">{t("homepage.welcomeMessage", { name: userName })}</div>
        <div className="action-buttons-container">
          <div className="button-container">
            <button className=" action-button gallery-button" onClick={() => navigate("/gallery")}>
              <img src={galleryIcon} alt="gallery icon" className="action-button-icon" />
              <p className="action-buttons-text">{t("homepage.mediaGallery")}</p>
            </button>
          </div>
          <div className="button-container">
            <button className="action-button exercise-button" onClick={() => navigate("/exerciseselection")}>
              <img src={exerciseIcon} alt="exercise-icon" className="action-button-icon" />
              <p className="action-buttons-text">{t("homepage.exercises")}</p>
            </button>
          </div>
          <div className="button-container">
            <button className="action-button add-button" onClick={() => navigate("/addsupport")}>
              <img src={friendIcon} alt="friends icon" className="action-button-icon" />
              <p className="action-buttons-text">{t("homepage.addFriendsFamily")}</p>
            </button>
          </div>
          <div className="button-container">
            <button className="action-button mypage-button" onClick={() => navigate("/mypage")}>
              <img src={mypageIcon} alt="mypage icon" className="action-button-icon" />
              <p className="action-buttons-text">{t("homepage.myPage")}</p>
            </button>
          </div>
        </div>


      </div>
    </div >
  );
}

export default PrimaryHomePage;
