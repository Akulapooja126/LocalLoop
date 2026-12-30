import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';

export function LoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { notify } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      if (data.success && data.token && data.user) {
        setSession(data.token, data.user, data.seller);
        notify(`Welcome back, ${data.user.name}.`, 'success');
        if (data.user.role === 'admin') navigate('/admin');
        else if (data.user.role === 'seller') navigate('/seller');
        else navigate('/dashboard');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white rounded-2xl p-8 border border-black/[0.06] shadow-sm">
        <h1 className="text-3xl font-semibold text-[#242424]">Sign In</h1>
        <p className="mt-1.5 text-sm text-neutral-600">
          Access your LocalLoop customer, seller, or administrator account.
        </p>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-neutral-700 mb-1">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-black/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-neutral-700 mb-1">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-black/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-black/[0.06] text-xs text-neutral-600 space-y-2 text-center">
          <p>
            New shopper?{' '}
            <Link to="/register" className="font-medium text-[#176B45] hover:underline">
              Create a customer account
            </Link>
          </p>
          <p>
            Run a local business?{' '}
            <Link to="/seller/register" className="font-medium text-[#176B45] hover:underline">
              Register as a seller
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
