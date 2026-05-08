import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DarkModeToggle from "./DarkModeToggle";
import { createAccount } from "../api/auth";
import { useAuth } from "../context/AuthContext";
import { resolveHomeRoute } from "../utils/authRouting";


import CogniSphereIconDark from '../assets/cognisphere-icon-white.png';
import CogniSphereIconLight from '../assets/cognisphere-icon-black.png';
import "./CreateAccount.css";

function CreateAccount() {
  const navigate = useNavigate();
  const { login: contextLogin } = useAuth();
  const [fname, setFname] = useState("");
  const [lname, setLname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordValid, setPasswordValid] = useState({
    length: false,
    lower:  false,
    upper:  false,
    digit:  false,
    special:false,
  });
  const [birthday, setBirthday] = useState("");
  const [accountTypes, setAccountTypes] = useState([]); // accountType -> accountTypes로 변경
  const [error, setError] = useState("");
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

  useEffect(() => {
    const pwd = password;
    setPasswordValid({
      length: pwd.length >= 8,
      lower:  /[a-z]/.test(pwd),
      upper:  /[A-Z]/.test(pwd),
      digit:  /\d/.test(pwd),
      special:/[!@#$%^&*(),.?":{}|<>]/.test(pwd),
    });
  }, [password]);  

  // Set icon to appropriate theme version
  const iconSrc = theme === "dark"
    ? CogniSphereIconDark
    : CogniSphereIconLight;

  // accountType select 제거, 체크박스 UI 추가
  const handleCreateAccount = async () => {
    if (!email || !password || !birthday) {
      setError("All fields are required!");
      return;
    }
    const hasPrimary = accountTypes.includes("primary");
    const hasSupport = accountTypes.includes("support");
    if (!hasPrimary || !hasSupport) {
      setError("You must select both Primary User and Support User.");
      return;
    }
    if (!birthday.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
      setError("Date of birth must be MM/DD/YYYY.");
      return;
    }
    setError("");

    const [month, day, year] = birthday.split("/");
    const formattedBirthday = `${year}-${month}-${day}`;

    let account_type;
    if (accountTypes.length === 2) {
      account_type = "both"; // 또는 ["primary", "support"]
    } else {
      account_type = accountTypes[0];
    }

    try {
      const response = await createAccount(fname, lname, email, password, formattedBirthday, account_type);

      if (response.data && response.data.idToken) {
        const idToken = response.data.idToken;
        const {
          is_primary,
          is_support,
          account_type,
          active_role,
          first_name: resFirst,
          last_name: resLast,
          id,
          uid,
        } = response.data;

        const nextUser = {
          is_primary,
          is_support,
          account_type,
          active_role,
          first_name: resFirst ?? fname,
          last_name: resLast ?? lname,
          id: id ?? uid,
          uid: uid ?? id,
        };

        contextLogin(idToken, nextUser);

        setTimeout(() => {
          navigate(resolveHomeRoute(nextUser));
        }, 2000);
      }

    } catch (error) {
      if (error.response && error.response.data && error.response.data.message) {
        setError(`Account Creation failed: ${error.response.data.message}`);
      } else if (error.request) {
         setError("Account Creation failed: No response received from server.");
      }
      else {
        setError("An error occurred during login. Please try again.");
      }
      console.error("Account Creation API error:", error);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      handleCreateAccount();
    }
  };

  return (
    <div className="container">
      <div className="left-side">
        <img src={iconSrc} alt="CogniSphere Icon" className="landing-page-icon" />
        <h1 className="landing-page-title">CogniSphere</h1>
        <div className="theme-toggle">
          <DarkModeToggle />
        </div>
      </div>
      <div className="right-side">
        <div className="login-box">
          <div className="welcome-back">Create an Account</div>

          <div className="name-input-container">
            <input
              type="text"
              placeholder="First Name"
              className="name-input"
              value={fname}
              onChange={(e) => setFname(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <input
              type="text"
              placeholder="Last Name"
              className="name-input"
              value={lname}
              onChange={(e) => setLname(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>

          <input
            type="email"
            placeholder="Email"
            className="login-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <input
            type="password"
            placeholder="Password"
            className="login-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <div className="password-requirements">
            <p>Password must include:</p>
            <ul>
              <li className={passwordValid.length  ? "valid" : "invalid"}>
                At least 8 characters
              </li>
              <li className={passwordValid.lower   ? "valid" : "invalid"}>
                A lowercase letter
              </li>
              <li className={passwordValid.upper   ? "valid" : "invalid"}>
                An uppercase letter
              </li>
              <li className={passwordValid.digit   ? "valid" : "invalid"}>
                A digit
              </li>
              <li className={passwordValid.special ? "valid" : "invalid"}>
                A special character (!@#$…)
              </li>
            </ul>
          </div>
          <label className="create-account-field-label" htmlFor="create-account-dob">
            Date of Birth
          </label>
          <input
            type="text"
            id="create-account-dob"
            className="login-input"
            placeholder="MM/DD/YYYY"
            inputMode="numeric"
            autoComplete="bday"
            maxLength={10}
            value={birthday}
            onChange={(e) => {
              let val = e.target.value.replace(/[^\d/]/g, "");
              if (val.length === 2 && !val.includes("/")) val += "/";
              if (val.length === 5 && val.split("/").length === 2) val += "/";
              val = val.slice(0, 10);
              setBirthday(val);
            }}
            onKeyDown={handleKeyDown}
          />
          {/* accountType select 제거, 체크박스 UI 추가 */}
          <div className="account-type-hint">
            You must check both Primary User
            <br />
            and Support User to complete registration.
          </div>
          <div className="account-type-checkboxes">
            <label>
              <input
                type="checkbox"
                checked={accountTypes.includes("primary")}
                onChange={() => {
                  setAccountTypes(prev =>
                    prev.includes("primary")
                      ? prev.filter(t => t !== "primary")
                      : [...prev, "primary"]
                  );
                }}
              />
              Primary User
            </label>
            <label>
              <input
                type="checkbox"
                checked={accountTypes.includes("support")}
                onChange={() => {
                  setAccountTypes(prev =>
                    prev.includes("support")
                      ? prev.filter(t => t !== "support")
                      : [...prev, "support"]
                  );
                }}
              />
              Support User
            </label>
          </div>

          {error && <p className="error-text">{error}</p>}

          <button className="create-account-btn" onClick={handleCreateAccount}>
            Create an Account
          </button>

          <a href="/" className="back-to-login">← Back to Login</a>
        </div>
      </div>
    </div >
  );
}

export default CreateAccount;
