import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';

const API_URL = import.meta.env.VITE_API_URL;

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }, [token]);

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  return (
    <BrowserRouter>
      <nav style={{ padding: '1rem', background: '#f0f0f0', marginBottom: '2rem' }}>
        <Link to="/" style={{ marginRight: '1rem' }}>Home</Link>
        <Link to="/public" style={{ marginRight: '1rem' }}>Public</Link>
        {token ? (
          <>
            <Link to="/private" style={{ marginRight: '1rem' }}>Private</Link>
            <button onClick={logout}>Logout</button>
          </>
        ) : (
          <Link to="/login">Login</Link>
        )}
      </nav>

      <div style={{ padding: '2rem' }}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/public" element={<PublicPage />} />
          <Route path="/login" element={<LoginPage setToken={setToken} />} />
          <Route path="/callback" element={<CallbackPage setToken={setToken} />} />
          <Route
            path="/private"
            element={token ? <PrivatePage token={token} /> : <Navigate to="/login" />}
          />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

function Home() {
  return (
    <div>
      <h1>Minimal Lambda App</h1>
      <p>A simple application with public and private routes.</p>
    </div>
  );
}

function PublicPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/api/public`)
      .then(res => res.json())
      .then(data => {
        setData(data);
        setLoading(false);
      });
  }, []);

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <h2>Public Page</h2>
      <pre>{JSON.stringify(data, null, 2)}</pre>
    </div>
  );
}

function LoginPage({ setToken }) {
  const handleLogin = async () => {
    // Generate PKCE code verifier and challenge
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = await generateCodeChallenge(codeVerifier);
    
    // Store code verifier for later use in callback
    sessionStorage.setItem('pkce_code_verifier', codeVerifier);
    
    // Redirect to Cognito with authorization code flow + PKCE
    const cognitoUrl = `https://${import.meta.env.VITE_COGNITO_DOMAIN}/oauth2/authorize?client_id=${import.meta.env.VITE_COGNITO_CLIENT_ID}&response_type=code&scope=openid+email+profile&redirect_uri=${encodeURIComponent(window.location.origin + '/callback')}&code_challenge=${codeChallenge}&code_challenge_method=S256`;
    window.location.href = cognitoUrl;
  };

  return (
    <div>
      <h2>Login</h2>
      <button onClick={handleLogin}>Login with AWS Cognito</button>
    </div>
  );
}

// PKCE helper functions
function generateCodeVerifier() {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64URLEncode(array);
}

async function generateCodeChallenge(verifier) {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return base64URLEncode(new Uint8Array(hash));
}

function base64URLEncode(buffer) {
  const base64 = btoa(String.fromCharCode(...buffer));
  return base64
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

function CallbackPage({ setToken }) {
  const [error, setError] = useState(null);

  useEffect(() => {
    const exchangeCodeForToken = async () => {
      // Get authorization code from URL
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      
      if (!code) {
        setError('No authorization code received');
        setTimeout(() => window.location.href = '/login', 2000);
        return;
      }

      // Get stored code verifier
      const codeVerifier = sessionStorage.getItem('pkce_code_verifier');
      if (!codeVerifier) {
        setError('Missing PKCE code verifier');
        setTimeout(() => window.location.href = '/login', 2000);
        return;
      }

      try {
        // Exchange code for tokens
        const tokenEndpoint = `https://${import.meta.env.VITE_COGNITO_DOMAIN}/oauth2/token`;
        const response = await fetch(tokenEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            client_id: import.meta.env.VITE_COGNITO_CLIENT_ID,
            code: code,
            redirect_uri: window.location.origin + '/callback',
            code_verifier: codeVerifier,
          }),
        });

        if (!response.ok) {
          throw new Error('Token exchange failed');
        }

        const data = await response.json();
        
        // Clean up
        sessionStorage.removeItem('pkce_code_verifier');
        
        // Store access token
        setToken(data.access_token);
        
        // Redirect to private page
        window.location.href = '/private';
      } catch (err) {
        console.error('Token exchange error:', err);
        setError('Failed to complete login');
        setTimeout(() => window.location.href = '/login', 2000);
      }
    };

    exchangeCodeForToken();
  }, [setToken]);

  return (
    <div>
      <h2>Logging in...</h2>
      {error ? (
        <p style={{ color: 'red' }}>{error}</p>
      ) : (
        <p>Please wait while we complete your login.</p>
      )}
    </div>
  );
}

function PrivatePage({ token }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [inputData, setInputData] = useState('');

  useEffect(() => {
    fetch(`${API_URL}/api/private`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    })
      .then(res => res.json())
      .then(data => {
        setData(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [token]);

  const saveData = async () => {
    await fetch(`${API_URL}/api/private/data`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ data: inputData })
    });
    alert('Data saved!');
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <h2>Private Page</h2>
      <pre>{JSON.stringify(data, null, 2)}</pre>
      
      <div style={{ marginTop: '2rem' }}>
        <h3>Save Data</h3>
        <input
          type="text"
          value={inputData}
          onChange={(e) => setInputData(e.target.value)}
          placeholder="Enter some data"
          style={{ marginRight: '1rem', padding: '0.5rem' }}
        />
        <button onClick={saveData}>Save</button>
      </div>
    </div>
  );
}

export default App;
