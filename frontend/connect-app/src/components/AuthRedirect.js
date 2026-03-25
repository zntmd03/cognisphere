import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { resolveHomeRoute } from '../utils/authRouting';

function AuthRedirect() {
    const navigate = useNavigate();
    const { token, user } = useAuth();
    const [redirectAttempted, setRedirectAttempted] = useState(false);

    useEffect(() => {
        console.log('AuthRedirect: useEffect triggered');
        console.log('AuthRedirect: Current state - token:', !!token, 'user:', user, 'redirectAttempted:', redirectAttempted);
        
        // Prevent infinite redirects
        if (redirectAttempted) {
            console.log('AuthRedirect: Redirect already attempted, preventing infinite loop');
            return;
        }

        // Add a small delay to ensure state is stable
        const timer = setTimeout(() => {
            if (token && user) {
                console.log('AuthRedirect: User authenticated, checking account type:', user);
                setRedirectAttempted(true);
                const nextRoute = resolveHomeRoute(user);
                console.log('AuthRedirect: redirecting to', nextRoute);
                navigate(nextRoute, { replace: true });
            } else if (token && !user) {
                // Token exists but no user data, redirect to landing page
                console.log('AuthRedirect: Token exists but no user data, redirecting to landing page');
                setRedirectAttempted(true);
                navigate('/landing', { replace: true });
            } else {
                // No token, stay on landing page
                console.log('AuthRedirect: No token, staying on landing page');
                setRedirectAttempted(true);
                navigate('/landing', { replace: true });
            }
        }, 100); // Small delay to ensure state is stable

        return () => clearTimeout(timer);
    }, [token, user, navigate, redirectAttempted]);

    // Show loading while redirecting
    return (
        <div style={{ 
            display: 'flex', 
            flexDirection: 'column',
            justifyContent: 'center', 
            alignItems: 'center', 
            height: '100vh',
            fontSize: '18px',
            fontFamily: 'Arial, sans-serif'
        }}>
            <div>Redirecting...</div>
            <div style={{ fontSize: '14px', marginTop: '10px', color: '#666' }}>
                Token: {token ? 'Yes' : 'No'} | User: {user ? 'Yes' : 'No'}
            </div>
            <div style={{ fontSize: '12px', marginTop: '5px', color: '#999' }}>
                Redirect attempted: {redirectAttempted ? 'Yes' : 'No'}
            </div>
        </div>
    );
}

export default AuthRedirect; 