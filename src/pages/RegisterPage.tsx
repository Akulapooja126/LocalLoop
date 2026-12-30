import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';

export function RegisterPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { notify } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post('/auth/register', { name, email, phone, password });
      if (data.success && data.token && data.user) {
        setSession(data.token, data.user);
        notify('Account created successfully.', 'success');
        navigate('/dashboard');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white rounded-2xl p-8 border border-black/[0.06] shadow-sm">
        <h1 className="text-3xl font-semibold text-[#242424]">Create Account</h1>
        <p className="mt-1.5 text-sm text-neutral-600">
          Shop local makers, save favorites, and track neighborhood deliveries.
        </p>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-neutral-700 mb-1">
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Sharma"
              className="w-full rounded-lg border border-black/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-neutral-700 mb-1">
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-black/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
            />
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-xs font-medium text-neutral-700 mb-1">
              Phone number (optional)
            </label>
            <input
              id="reg-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98450 00000"
              className="w-full rounded-lg border border-black/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-neutral-700 mb-1">
              Password (min. 6 characters)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a secure password"
              className="w-full rounded-lg border border-black/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Creating account...' : 'Create Customer Account'}
          </button>
        </form>

        <p className="mt-6 text-xs text-neutral-600 text-center">
          Already registered?{' '}
          <Link to="/login" className="font-medium text-[#176B45] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
