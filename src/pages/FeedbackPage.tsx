import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { api, extractErrorMessage, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import type { FeedbackItem } from '../types';

const FEEDBACK_CATEGORIES = [
  'Website issue',
  'Product issue',
  'Seller issue',
  'Order issue',
  'Payment issue',
  'Feature request',
  'General feedback',
];

export function FeedbackPage() {
  const { user } = useAuth();
  const { notify } = useToast();

  const [category, setCategory] = useState(FEEDBACK_CATEGORIES[0]);
  const [rating, setRating] = useState(5);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<FeedbackItem[]>([]);

  const loadHistory = async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/feedback/my');
      if (data.success) setHistory(data.feedback || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [user]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const { data } = await api.post('/uploads/image', fd);
      if (data.success && data.url) {
        setAttachmentUrl(data.url);
        notify(`Screenshot uploaded (${data.storage === 'cloudinary' ? 'Cloudinary' : 'local storage'}).`, 'success');
      }
    } catch (err) {
      notify(extractErrorMessage(err, 'Screenshot upload failed.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/feedback', { category, rating, subject, message, attachmentUrl });
      setSubject('');
      setMessage('');
      setAttachmentUrl('');
      notify('Feedback submitted. Thank you for helping improve LocalLoop!', 'success');
      await loadHistory();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not submit feedback.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-3xl font-semibold text-[#242424]">Customer Feedback</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Report an issue, request a feature, or share your experience directly with our marketplace administrators.
      </p>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-black/[0.06]">
          <h2 className="text-lg font-semibold text-[#242424]">Submit Feedback</h2>
          {!user ? (
            <div className="py-10 text-center">
              <p className="text-sm text-neutral-600">
                Please sign in so our team can track and respond to your feedback.
              </p>
              <Link
                to="/login"
                className="mt-4 inline-block px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white"
              >
                Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="fb-cat" className="block text-xs font-medium text-neutral-700 mb-1">
                    Category
                  </label>
                  <select
                    id="fb-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm"
                  >
                    {FEEDBACK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fb-rating" className="block text-xs font-medium text-neutral-700 mb-1">
                    Overall rating
                  </label>
                  <select
                    id="fb-rating"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm"
                  >
                    <option value={5}>5 — Excellent</option>
                    <option value={4}>4 — Good</option>
                    <option value={3}>3 — Okay</option>
                    <option value={2}>2 — Needs work</option>
                    <option value={1}>1 — Poor</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="fb-subject" className="block text-xs font-medium text-neutral-700 mb-1">
                  Subject
                </label>
                <input
                  id="fb-subject"
                  required
                  minLength={3}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short summary of your message"
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="fb-msg" className="block text-xs font-medium text-neutral-700 mb-1">
                  Message
                </label>
                <textarea
                  id="fb-msg"
                  required
                  minLength={8}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share details so we can help quickly..."
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-neutral-700 mb-1">
                  Optional screenshot attachment (JPEG/PNG/WebP, max 5MB)
                </span>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-dashed border-black/[0.2] text-xs font-medium text-neutral-700 hover:border-[#176B45] cursor-pointer">
                  <Upload className="w-4 h-4 text-[#176B45]" />
                  {uploading ? 'Uploading...' : attachmentUrl ? 'Replace screenshot' : 'Choose screenshot'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUpload(f);
                    }}
                  />
                </label>
                {attachmentUrl && (
                  <p className="mt-1.5 text-xs text-[#176B45]">Attachment ready: {attachmentUrl}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Feedback'}
              </button>
            </form>
          )}
        </div>

        <div className="lg:col-span-6 space-y-4">
          <h2 className="text-lg font-semibold text-[#242424]">Your Feedback History</h2>
          {!user ? (
            <p className="text-sm text-neutral-500">Sign in to view past submissions and responses.</p>
          ) : history.length === 0 ? (
            <p className="text-sm text-neutral-500 bg-white rounded-xl p-6 border border-black/[0.06]">
              No feedback submitted yet.
            </p>
          ) : (
            history.map((f) => (
              <div key={f._id} className="bg-white rounded-xl p-5 border border-black/[0.06] space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-neutral-500">
                      {f.category} · {f.rating}/5 · {formatDate(f.createdAt)}
                    </p>
                    <h3 className="text-base font-semibold text-[#242424] font-sans mt-0.5">
                      {f.subject}
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-[#176B45] whitespace-nowrap">
                    {f.status}
                  </span>
                </div>
                <p className="text-sm text-neutral-700 leading-relaxed">{f.message}</p>
                {f.adminResponse && (
                  <div className="mt-3 rounded-lg bg-[#E8F5EC] p-3 text-xs text-[#242424]">
                    <p className="font-semibold text-[#176B45]">Administrator response</p>
                    <p className="mt-1 leading-relaxed">{f.adminResponse}</p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
