import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';

export default function UserCard({ user: targetUser, onFollowChange }) {
  const { user: me, addToast } = useAuth();
  const [following, setFollowing] = useState(targetUser.isFollowing);
  const [loading, setLoading] = useState(false);

  if (targetUser.id === me?.id) return null;

  const handleFollow = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    const prev = following;
    setFollowing(!following);
    try {
      const res = await api.post('/follow-user', { targetUserId: targetUser.id });
      setFollowing(res.data.following);
      onFollowChange?.(targetUser.id, res.data.following);
      addToast(res.data.following ? `Following ${targetUser.name}` : `Unfollowed ${targetUser.name}`, 'success');
    } catch {
      setFollowing(prev);
      addToast('Failed to update follow', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
      <Link to={`/profile/${targetUser.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
        <div className="avatar avatar-md">
          <img src={targetUser.avatar} alt={targetUser.name} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {targetUser.name}
          </div>
          {targetUser.followerCount !== undefined && (
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              {targetUser.followerCount} followers
            </div>
          )}
          {targetUser.mutualCount > 0 && (
            <div style={{ fontSize: '0.7rem', color: 'var(--purple)' }}>
              {targetUser.mutualCount} mutual connections
            </div>
          )}
        </div>
      </Link>
      <button
        className={`btn btn-sm ${following ? 'btn-ghost' : 'btn-primary'}`}
        onClick={handleFollow}
        disabled={loading}
        style={{ flexShrink: 0 }}
      >
        {loading ? '...' : following ? 'Unfollow' : 'Follow'}
      </button>
    </div>
  );
}
