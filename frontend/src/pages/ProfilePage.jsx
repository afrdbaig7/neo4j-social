import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import PostCard from '../components/PostCard';
import './ProfilePage.css';

export default function ProfilePage() {
  const { userId } = useParams();
  const { user: me, addToast } = useAuth();
  const navigate = useNavigate();
  const targetId = userId || me?.id;

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [likedPosts, setLikedPosts] = useState([]);
  const [mutuals, setMutuals] = useState([]);
  const [tab, setTab] = useState('posts');
  const [loading, setLoading] = useState(true);
  const [followLoading, setFollowLoading] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, [targetId]);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const [profileRes, postsRes, likedRes] = await Promise.all([
        api.get(`/profile/${targetId}`),
        api.get(`/my-posts?limit=20`),
        api.get(`/liked-posts/${targetId}`),
      ]);
      setProfile(profileRes.data.user);
      setPosts(postsRes.data.posts || []);
      setLikedPosts(likedRes.data.posts || []);

      // Fetch mutual followers only if viewing someone else
      if (targetId !== me?.id) {
        try {
          const mutualsRes = await api.get(`/mutual-followers/${targetId}`);
          setMutuals(mutualsRes.data.mutualFollowers || []);
        } catch {}
      }
    } catch {
      addToast('Failed to load profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFollow = async () => {
    if (followLoading || !profile) return;
    setFollowLoading(true);
    const prev = profile.isFollowing;
    setProfile((p) => ({ ...p, isFollowing: !p.isFollowing }));
    try {
      const res = await api.post('/follow-user', { targetUserId: targetId });
      setProfile((p) => ({
        ...p,
        isFollowing: res.data.following,
        followerCount: res.data.followerCount,
      }));
      addToast(res.data.following ? `Following ${profile.name}` : `Unfollowed ${profile.name}`, 'success');
    } catch {
      setProfile((p) => ({ ...p, isFollowing: prev }));
      addToast('Failed to update follow', 'error');
    } finally {
      setFollowLoading(false);
    }
  };

  if (loading) return (
    <div className="loading-center" style={{ minHeight: '50vh' }}>
      <div className="spinner" style={{ width: 28, height: 28 }} />
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--cyan)' }}>
        LOADING NODE...
      </span>
    </div>
  );

  if (!profile) return (
    <div className="empty-state">
      <div className="icon">◎</div>
      <h3>User not found</h3>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)} style={{ marginBottom: 8 }}>
          ← Back
        </button>
        <h2>{profile.isMe ? 'My Profile' : profile.name}</h2>
      </div>

      <div className="profile-body">
        {/* Profile card */}
        <div className="profile-card card">
          <div className="profile-top">
            <div className="avatar avatar-xl profile-avatar">
              <img src={profile.avatar} alt={profile.name} />
            </div>
            <div className="profile-info">
              <h2 className="profile-name">{profile.name}</h2>
              <p className="profile-email mono">{profile.email}</p>
              {profile.bio && <p className="profile-bio">{profile.bio}</p>}
            </div>
            {!profile.isMe && (
              <button
                className={`btn ${profile.isFollowing ? 'btn-ghost' : 'btn-primary'}`}
                onClick={handleFollow}
                disabled={followLoading}
              >
                {followLoading ? '...' : profile.isFollowing ? 'Unfollow' : 'Follow'}
              </button>
            )}
          </div>

          {/* Stats */}
          <div className="profile-stats">
            {[
              [profile.postCount, 'Posts'],
              [profile.followerCount, 'Followers'],
              [profile.followingCount, 'Following'],
            ].map(([val, label]) => (
              <div key={label} className="stat-chip">
                <span className="value">{val ?? 0}</span>
                <span className="label">{label}</span>
              </div>
            ))}
          </div>

          {/* Mutual followers */}
          {mutuals.length > 0 && (
            <div className="mutuals-section">
              <span className="badge badge-purple" style={{ marginRight: 8 }}>MUTUALS</span>
              <div className="mutuals-avatars">
                {mutuals.slice(0, 5).map((m) => (
                  <div key={m.id} className="avatar avatar-sm mutual-avatar" title={m.name}>
                    <img src={m.avatar} alt={m.name} />
                  </div>
                ))}
                {mutuals.length > 5 && (
                  <span className="mutual-more mono">+{mutuals.length - 5}</span>
                )}
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {mutuals.length} mutual follower{mutuals.length !== 1 ? 's' : ''}
              </span>
            </div>
          )}

          {/* Cypher label */}
          <div style={{ marginTop: 12, padding: '8px 10px', background: 'var(--surface-2)', borderRadius: 'var(--radius)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="badge badge-cyan">CYPHER</span>
            <code style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
              MATCH (u:User &#123;id: "{targetId?.slice(0,8)}..."&#125;)
            </code>
          </div>
        </div>

        {/* Tabs */}
        <div className="profile-tabs">
          {[
            ['posts', `Posts (${posts.length})`],
            ['liked', `Liked (${likedPosts.length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              className={`tab-btn ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Posts grid */}
        <div className="posts-list">
          {(tab === 'posts' ? posts : likedPosts).length === 0 ? (
            <div className="empty-state">
              <div className="icon">{tab === 'posts' ? '⬡' : '♡'}</div>
              <h3>{tab === 'posts' ? 'No posts yet' : 'No liked posts'}</h3>
            </div>
          ) : (
            (tab === 'posts' ? posts : likedPosts).map((post) => (
              <PostCard key={post.id} post={post} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
