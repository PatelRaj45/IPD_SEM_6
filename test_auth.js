
const API_URL = 'http://localhost:5000/api/auth';

async function testAuth() {
  try {
    console.log('Testing Registration...');
    const email = `test_${Date.now()}@example.com`;
    const password = 'password123';
    
    try {
      const regRes = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test User',
          email,
          password,
          role: 'user'
        })
      });
      
      const regData = await regRes.json();
      if (!regRes.ok) {
        console.error('Registration Failed:', regRes.status, regData);
      } else {
        console.log('Registration Success:', regRes.status);
      }
    } catch (e) {
      console.error('Registration Network Error:', e.message);
    }

    console.log('Testing Login...');
    try {
      const loginRes = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password
        })
      });
      
      const loginData = await loginRes.json();
      if (!loginRes.ok) {
        console.error('Login Failed:', loginRes.status, loginData);
      } else {
        console.log('Login Success:', loginRes.status);
        console.log('Tokens received:', !!loginData.accessToken, !!loginData.refreshToken);
      }
    } catch (e) {
      console.error('Login Network Error:', e.message);
    }

  } catch (err) {
    console.error('Unexpected error:', err.message);
  }
}

testAuth();
