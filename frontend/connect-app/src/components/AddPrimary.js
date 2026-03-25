import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./AddPrimarySupport.css";
import { validateOTP } from "../api/database";
import DarkModeToggle from "./DarkModeToggle";
import { useAuth } from "../context/AuthContext";
import Alert from "./Alert";

function AddPrimary() {
    const navigate = useNavigate();
    const { token } = useAuth();

    const [code, setCode] = useState("");
    const [showAlert, setShowAlert] = useState(false);
    const [alertTitle, setAlertTitle] = useState("");
    const [alertMsg, setAlertMsg] = useState("");

    useEffect(() => {
        if (!token) {
            setTimeout(() => navigate("/"), 100);
            return;
        }
        // Debug: Check if token is properly set
        console.log("AddPrimary: Token available:", !!token);
    }, [token, navigate]);

    const handleConnectUser = async () => {
        if (!code || code.trim() === "") {
            setAlertTitle("Error");
            setAlertMsg("Please enter a valid 6-digit code.");
            setShowAlert(true);
            return;
        }

        if (code.length !== 6) {
            setAlertTitle("Error");
            setAlertMsg("Code must be exactly 6 digits long.");
            setShowAlert(true);
            return;
        }

        try {
            console.log("AddPrimary: Attempting to validate OTP:", code);
            console.log("AddPrimary: Token available:", !!token);
            
            const response = await validateOTP(code);
            console.log("AddPrimary: OTP validation successful:", response);
            
            setAlertTitle("Primary User Added!");
            setAlertMsg("Successfully connected with the primary user!");
            setShowAlert(true);
            
            // Wait a moment after success then navigate back
            setTimeout(() => {
                navigate("/supporthomepage");
            }, 2000);
            
        } catch (error) {
            console.error("AddPrimary: OTP validation failed:", error);
            
            let errorMessage = "Unknown error occurred.";
            
            if (error.response) {
                // Server responded with error status
                console.error("AddPrimary: Server error response:", error.response.data);
                console.error("AddPrimary: Server error status:", error.response.status);
                console.error("AddPrimary: Full error response:", JSON.stringify(error.response, null, 2));
                
                if (error.response.data && error.response.data.message) {
                    errorMessage = error.response.data.message;
                } else if (error.response.data && error.response.data.error) {
                    errorMessage = error.response.data.error;
                } else if (error.response.status === 400) {
                    errorMessage = `Invalid request (400): ${JSON.stringify(error.response.data)}`;
                } else if (error.response.status === 401) {
                    errorMessage = "Authentication failed. Please log in again.";
                } else if (error.response.status === 404) {
                    errorMessage = "OTP code not found or expired.";
                } else {
                    errorMessage = `Server error (${error.response.status}): ${error.response.statusText}`;
                }
            } else if (error.request) {
                // Request was made but no response received
                console.error("AddPrimary: No response received:", error.request);
                errorMessage = "No response from server. Please check your internet connection.";
            } else {
                // Error occurred while setting up the request
                console.error("AddPrimary: Request setup error:", error.message);
                errorMessage = `Request error: ${error.message}`;
            }
            
            setAlertTitle("Could Not Add Primary User.");
            setAlertMsg(`Error: ${errorMessage}`);
            setShowAlert(true);
        }
    };

    const handleKeyDown = (event) => {
        if (event.key === 'Enter') {
            handleConnectUser();
        }
    };

    return (
        <div className="addpage-container">
            <nav className="nav-bar">
                <a href="/supporthomepage"><div className="title">CogniSphere</div></a>
                <div className="navbar-separator"></div>
                <DarkModeToggle />
                <button className="logout-button" onClick={() => navigate("/supporthomepage")}>← Back</button>
            </nav>
            <div className="addpage-inner-box">
                <div className="addpage-title-text">Add a Primary User</div>
                <p className="addpage-text">Enter the 6-digit code from your Primary User:</p>
                <input
                    type="text"
                    placeholder="Enter code here"
                    className="add-code-input"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    onKeyDown={handleKeyDown}
                    maxLength={6}
                    pattern="[0-9]{6}"
                />
                <button onClick={handleConnectUser} className="generate-button">Connect!</button>
                
                {/* Debug info display (only in development environment) */}
                {process.env.NODE_ENV === 'development' && (
                    <div style={{ marginTop: '20px', fontSize: '14px', color: '#666' }}>
                        <p>Debug Info:</p>
                        <p>Token available: {token ? 'Yes' : 'No'}</p>
                        <p>Code length: {code.length}/6</p>
                    </div>
                )}
            </div>
            {showAlert && (
                <div>
                    <Alert
                        title={alertTitle}
                        description={alertMsg}
                        show={showAlert}
                        onClose={() => setShowAlert(false)}
                    >
                        <button className="cancel-remove-btn" onClick={() => setShowAlert(false)}>Close</button>
                    </Alert>
                </div>
            )}
        </div >
    );
}

export default AddPrimary;