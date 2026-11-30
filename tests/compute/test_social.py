"""Community interactions (backend/routes/social.py): access rules, threads, likes, danmaku, shares.

Video rows are inserted directly: these tests check social rules, not the upload pipeline.
Run with BETALAB_TEST_DB=1 against a disposable database (see README, Testing).
"""
import os
import unittest
from uuid import uuid4
from support import database as db_support


@unittest.skipUnless(os.getenv('BETALAB_TEST_DB') == '1', 'Requires disposable PostgreSQL schema')
class SocialTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        db_support.setup_database(cls)
        from starlette.testclient import TestClient
        cls.carol = TestClient(cls.api.app, headers={'origin': 'http://localhost:8443'})
        response = cls.carol.post('/api/auth/register', json=dict(username='socialcarol', password='phase2-local-test-only'))
        assert response.status_code == 201, response.text
        cls.carol.headers['x-csrf-token'] = response.json()['csrf_token']
        cls.anonymous = TestClient(cls.api.app, headers={'origin': 'http://localhost:8443'})

    @classmethod
    def tearDownClass(cls):
        cls.carol.close()
        cls.anonymous.close()
        db_support.teardown_database(cls)

    def make_video(self, owner_id, visibility='public', share_as_beta=False, duration=12):
        from backend.database import database
        video_id = str(uuid4())
        with database() as db:
            db.execute('INSERT INTO user_videos(id,owner_id,route_id,visibility,share_as_beta,original_name,title,'
                       'storage_key,media_type,size_bytes,duration_seconds) '
                       "VALUES (%s,%s,'test-route',%s,%s,'clip.mp4','Clip',%s,'video/mp4',1000,%s)",
                       (video_id, owner_id, visibility, share_as_beta, f'test/{video_id}.mp4', duration))
        return video_id

    def set_visibility(self, video_id, visibility):
        response = self.alice.patch(f'/api/videos/{video_id}', json={'visibility': visibility})
        self.assertEqual(response.status_code, 200, response.text)

    def post(self, client, video_id, **body):
        return client.post(f'/api/videos/{video_id}/comments', json=body)

    # ------------------------------------------------------------- comments

    def test_comment_lifecycle_on_public_video(self):
        video = self.make_video(self.alice_id)
        created = self.post(self.bob, video, body='  Nice drop knee  ')
        self.assertEqual(created.status_code, 201, created.text)
        comment = created.json()
        self.assertEqual(comment['body'], 'Nice drop knee')
        self.assertEqual(comment['author']['id'], self.bob_id)
        self.assertTrue(comment['can_delete'])
        listed = self.alice.get(f'/api/videos/{video}/comments').json()
        self.assertEqual(listed['total'], 1)
        self.assertFalse(listed['items'][0]['can_delete'])  # the video owner is not the author
        self.assertEqual(self.alice.delete(f"/api/comments/{comment['id']}").status_code, 403)
        self.assertEqual(self.bob.delete(f"/api/comments/{comment['id']}").status_code, 204)
        self.assertEqual(self.alice.get(f'/api/videos/{video}/comments').json()['total'], 0)

    def test_private_video_comments_are_invisible_to_others(self):
        video = self.make_video(self.alice_id, 'private')
        self.assertEqual(self.post(self.alice, video, body='note to self').status_code, 201)
        self.assertEqual(self.bob.get(f'/api/videos/{video}/comments').status_code, 404)
        self.assertEqual(self.post(self.bob, video, body='hi').status_code, 404)

    def test_public_then_private_revokes_comment_access(self):
        video = self.make_video(self.alice_id)
        comment = self.post(self.bob, video, body='great send').json()
        self.set_visibility(video, 'private')
        self.assertEqual(self.bob.get(f'/api/videos/{video}/comments').status_code, 404)
        self.assertEqual(self.post(self.bob, video, body='still?').status_code, 404)
        self.assertEqual(self.bob.delete(f"/api/comments/{comment['id']}").status_code, 404)
        self.assertEqual(self.alice.get(f'/api/videos/{video}/comments').json()['total'], 1)

    def test_validation_pagination_and_bad_ids(self):
        video = self.make_video(self.alice_id)
        self.assertEqual(self.post(self.alice, video, body='   ').status_code, 422)
        self.assertEqual(self.post(self.alice, video, body='x' * 501).status_code, 422)
        self.assertEqual(self.post(self.alice, video, body='ok', author_id='x').status_code, 422)
        for i in range(3):
            self.post(self.alice, video, body=f'c{i}')
        page = self.alice.get(f'/api/videos/{video}/comments?limit=2&offset=0').json()
        self.assertEqual([c['body'] for c in page['items']], ['c0', 'c1'])
        self.assertEqual(page['total'], 3)
        page2 = self.alice.get(f'/api/videos/{video}/comments?limit=2&offset=2').json()
        self.assertEqual([c['body'] for c in page2['items']], ['c2'])
        self.assertEqual(self.alice.get(f'/api/videos/{video}/comments?limit=0').status_code, 422)
        # Unknown ids are a plain 404, never a database error.
        self.assertEqual(self.alice.get('/api/videos/sample-zz/comments').status_code, 404)
        self.assertEqual(self.alice.put('/api/videos/not-a-video/like').status_code, 404)
        self.assertEqual(self.alice.delete('/api/comments/not-a-uuid').status_code, 404)

    def test_login_and_csrf_required(self):
        video = self.make_video(self.alice_id)
        self.assertEqual(self.anonymous.get(f'/api/videos/{video}/comments').status_code, 401)
        token = self.bob.headers.pop('x-csrf-token')
        try:
            self.assertEqual(self.post(self.bob, video, body='hi').status_code, 403)
        finally:
            self.bob.headers['x-csrf-token'] = token

    def test_deleting_video_removes_its_comments(self):
        video = self.make_video(self.alice_id)
        self.post(self.bob, video, body='bye')
        self.bob.put(f'/api/videos/{video}/like')
        self.bob.put(f'/api/videos/{video}/save')
        self.assertEqual(self.alice.delete(f'/api/videos/{video}').status_code, 204)
        self.assertEqual(self.alice.get(f'/api/videos/{video}/comments').status_code, 404)
        from backend.database import database
        with database() as db:
            for table in ('video_comments', 'video_likes', 'saved_videos', 'video_shares'):
                left = db.execute(f'SELECT count(*) AS n FROM {table} WHERE video_id = %s', (video,)).fetchone()['n']
                self.assertEqual(left, 0, table)

    # ------------------------------------------------- replies and comment likes

    def test_replies_stay_one_level_and_mention_the_reply_author(self):
        video = self.make_video(self.alice_id)
        top = self.post(self.bob, video, body='How do you start?', time_s=3.5).json()
        self.assertEqual((top['time_s'], top['parent_id'], top['reply_count']), (3.5, None, 0))
        reply = self.post(self.alice, video, body='Left hand first', parent_id=top['id'], time_s=9).json()
        self.assertEqual(reply['parent_id'], top['id'])
        self.assertIsNone(reply['reply_to'])
        self.assertIsNone(reply['time_s'])  # replies never become danmaku
        nested = self.post(self.carol, video, body='Thanks!', parent_id=reply['id']).json()
        self.assertEqual(nested['parent_id'], top['id'])
        self.assertEqual(nested['reply_to']['id'], self.alice_id)
        listed = self.bob.get(f'/api/videos/{video}/comments').json()
        self.assertEqual([c['id'] for c in listed['items']], [top['id']])
        self.assertEqual((listed['total'], listed['total_with_replies']), (1, 3))
        self.assertEqual(listed['items'][0]['reply_count'], 2)
        replies = self.bob.get(f"/api/comments/{top['id']}/replies").json()
        self.assertEqual([r['body'] for r in replies['items']], ['Left hand first', 'Thanks!'])
        self.assertEqual(self.bob.get(f"/api/comments/{reply['id']}/replies").status_code, 404)
        self.assertEqual(self.bob.get(f'/api/social/videos?ids={video}').json()['items'][video]['comment_count'], 3)
        self.assertEqual(self.bob.delete(f"/api/comments/{top['id']}").status_code, 204)
        self.assertEqual(self.bob.get(f'/api/videos/{video}/comments').json()['total_with_replies'], 0)

    def test_reply_parent_must_belong_to_the_same_visible_video(self):
        v1, v2 = self.make_video(self.alice_id), self.make_video(self.alice_id)
        top = self.post(self.alice, v1, body='first').json()
        self.assertEqual(self.post(self.bob, v2, body='x', parent_id=top['id']).status_code, 404)
        self.assertEqual(self.post(self.bob, v1, body='x', parent_id='nope').status_code, 404)

    def test_comment_likes(self):
        video = self.make_video(self.alice_id)
        c = self.post(self.alice, video, body='beta here').json()
        self.assertEqual(self.bob.put(f"/api/comments/{c['id']}/like").json(), {'liked': True, 'like_count': 1})
        self.assertEqual(self.bob.put(f"/api/comments/{c['id']}/like").json(), {'liked': True, 'like_count': 1})
        self.assertEqual(self.carol.put(f"/api/comments/{c['id']}/like").json()['like_count'], 2)
        item = self.bob.get(f'/api/videos/{video}/comments').json()['items'][0]
        self.assertEqual((item['like_count'], item['liked']), (2, True))
        self.assertFalse(self.alice.get(f'/api/videos/{video}/comments').json()['items'][0]['liked'])
        self.assertEqual(self.bob.delete(f"/api/comments/{c['id']}/like").json(), {'liked': False, 'like_count': 1})
        self.set_visibility(video, 'private')
        self.assertEqual(self.carol.put(f"/api/comments/{c['id']}/like").status_code, 404)

    # ------------------------------------------------------ danmaku and shares

    def test_danmaku_lists_timed_top_level_comments_in_playback_order(self):
        video = self.make_video(self.alice_id, duration=12)
        self.post(self.bob, video, body='late', time_s=8)
        first = self.post(self.bob, video, body='early', time_s=1.25).json()
        self.post(self.bob, video, body='no time')
        self.post(self.bob, video, body='reply', parent_id=first['id'], time_s=2)
        clamped = self.post(self.bob, video, body='past end', time_s=60).json()
        self.assertEqual(clamped['time_s'], 12)  # clamped to the video length
        self.assertEqual(self.post(self.bob, video, body='bad', time_s=-1).status_code, 422)
        items = self.carol.get(f'/api/videos/{video}/danmaku').json()['items']
        self.assertEqual([d['body'] for d in items], ['early', 'late', 'past end'])
        self.assertFalse(items[0]['mine'])
        self.assertTrue(self.bob.get(f'/api/videos/{video}/danmaku').json()['items'][0]['mine'])
        self.set_visibility(video, 'private')
        self.assertEqual(self.carol.get(f'/api/videos/{video}/danmaku').status_code, 404)

    def test_share_counts_people_not_clicks(self):
        video = self.make_video(self.alice_id)
        self.assertEqual(self.bob.post(f'/api/videos/{video}/share').json(), {'share_count': 1})
        self.assertEqual(self.bob.post(f'/api/videos/{video}/share').json(), {'share_count': 1})
        self.assertEqual(self.carol.post(f'/api/videos/{video}/share').json(), {'share_count': 2})
        self.assertEqual(self.alice.get(f'/api/social/videos?ids={video}').json()['items'][video]['share_count'], 2)
        private = self.make_video(self.alice_id, 'private')
        self.assertEqual(self.bob.post(f'/api/videos/{private}/share').status_code, 404)

    # ---------------------------------------------------- likes, saves, wanted

    def test_video_like_is_idempotent_and_counted(self):
        video = self.make_video(self.alice_id)
        self.assertEqual(self.bob.put(f'/api/videos/{video}/like').json(), {'liked': True, 'like_count': 1})
        self.assertEqual(self.bob.put(f'/api/videos/{video}/like').json(), {'liked': True, 'like_count': 1})
        self.assertEqual(self.carol.put(f'/api/videos/{video}/like').json()['like_count'], 2)
        self.assertEqual(self.bob.delete(f'/api/videos/{video}/like').json(), {'liked': False, 'like_count': 1})
        summary = self.bob.get(f'/api/social/videos?ids={video}').json()['items'][video]
        self.assertEqual(summary, {'like_count': 1, 'comment_count': 0, 'share_count': 0, 'liked': False, 'saved': False})

    def test_cannot_like_or_save_someone_elses_private_video(self):
        video = self.make_video(self.alice_id, 'private')
        self.assertEqual(self.bob.put(f'/api/videos/{video}/like').status_code, 404)
        self.assertEqual(self.bob.put(f'/api/videos/{video}/save').status_code, 404)
        self.assertEqual(self.alice.put(f'/api/videos/{video}/like').status_code, 200)

    def test_saved_list_follows_visibility(self):
        beta = self.make_video(self.alice_id, share_as_beta=True)
        plain = self.make_video(self.alice_id)
        self.assertEqual(self.bob.put(f'/api/videos/{beta}/save').json(), {'saved': True})
        self.assertEqual(self.bob.put(f'/api/videos/{plain}/save').status_code, 200)
        items = {v['id']: v for v in self.bob.get('/api/me/saved-videos').json()['items']}
        self.assertEqual(set(items), {beta, plain})
        self.assertEqual(items[beta]['content_url'], f'/api/videos/{beta}/content')
        self.assertIsNone(items[plain]['height_cm'])  # body data only for Beta shares
        self.set_visibility(plain, 'private')
        self.assertEqual({v['id'] for v in self.bob.get('/api/me/saved-videos').json()['items']}, {beta})
        self.assertEqual(self.bob.delete(f'/api/videos/{plain}/save').json(), {'saved': False})
        self.set_visibility(plain, 'public')
        self.assertEqual({v['id'] for v in self.bob.get('/api/me/saved-videos').json()['items']}, {beta})

    def test_social_summary_hides_inaccessible_and_ignores_bad_ids(self):
        public, private = self.make_video(self.alice_id), self.make_video(self.alice_id, 'private')
        self.post(self.bob, public, body='hi')
        items = self.bob.get(f'/api/social/videos?ids={public},{private},sample-a1,nope').json()['items']
        self.assertEqual(set(items), {public, 'sample-a1'})
        self.assertEqual(items[public]['comment_count'], 1)

    # -------------------------------------------------------- bundled samples

    def test_sample_videos_accept_every_interaction(self):
        sample = 'preset-beta-b1'
        self.assertEqual(self.bob.put(f'/api/videos/{sample}/like').json()['liked'], True)
        self.assertEqual(self.carol.put(f'/api/videos/{sample}/like').json()['like_count'], 2)
        self.assertEqual(self.bob.put(f'/api/videos/{sample}/save').json(), {'saved': True})
        root = self.post(self.bob, sample, body='Nice beta', time_s=999).json()
        self.assertEqual(root['time_s'], 32)  # clamped to the sample's length
        reply = self.post(self.carol, sample, body='agreed', parent_id=root['id'])
        self.assertEqual(reply.status_code, 201, reply.text)
        self.assertEqual(self.carol.put(f"/api/comments/{root['id']}/like").json()['like_count'], 1)
        self.assertEqual([d['body'] for d in self.carol.get(f'/api/videos/{sample}/danmaku').json()['items']],
                         ['Nice beta'])
        self.assertEqual(self.carol.post(f'/api/videos/{sample}/share').json(), {'share_count': 1})
        summary = self.bob.get(f'/api/social/videos?ids={sample}').json()['items'][sample]
        self.assertEqual(summary, {'like_count': 2, 'comment_count': 2, 'share_count': 1,
                                   'liked': True, 'saved': True})
        saved = self.bob.get('/api/me/saved-videos').json()['items']
        self.assertIn({'id': sample, 'title': "Nora P.'s beta", 'duration_seconds': 32.0,
                       'is_preset_sample': True, 'saved_at': saved[0]['saved_at']}, saved)
        self.assertEqual(self.bob.delete(f'/api/videos/{sample}/save').json(), {'saved': False})
        self.assertNotIn(sample, {v['id'] for v in self.bob.get('/api/me/saved-videos').json()['items']})
        self.assertEqual(self.bob.delete(f'/api/videos/{sample}/like').json(), {'liked': False, 'like_count': 1})
        self.assertEqual(self.anonymous.get(f'/api/videos/{sample}/comments').status_code, 401)

    def test_uppercase_uuid_reaches_the_same_video(self):
        video = self.make_video(self.alice_id)
        self.bob.put(f'/api/videos/{video.upper()}/like')
        self.assertTrue(self.bob.get(f'/api/social/videos?ids={video}').json()['items'][video]['liked'])

    # ------------------------------------------------------ author page (N2.8)

    def test_author_profile_shows_only_public_content(self):
        self.alice.patch('/api/profile/privacy',json={'account_visibility':'public','calendar_visible':False,'library_visible':True})
        public = self.make_video(self.alice_id, share_as_beta=True)
        private = self.make_video(self.alice_id, 'private')
        self.bob.put(f'/api/users/{self.alice_id}/follow')
        profile = self.bob.get(f'/api/users/{self.alice_id}/profile')
        self.assertEqual(profile.status_code, 200, profile.text)
        body = profile.json()
        ids = [v['id'] for v in body['videos']]
        self.assertIn(public, ids)
        self.assertNotIn(private, ids)
        self.assertTrue(body['following'])
        self.assertFalse(body['is_me'])
        self.assertGreaterEqual(body['follower_count'], 1)
        for leaked in ('saved', 'wanted_routes', 'skeletons', 'notifications', 'height_cm', 'password_hash'):
            self.assertNotIn(leaked, body)
        own = self.alice.get(f'/api/users/{self.alice_id}/profile').json()
        self.assertTrue(own['is_me'])
        self.assertNotIn(private, [v['id'] for v in own['videos']])  # always the public view
        self.assertEqual(self.bob.get(f'/api/users/{uuid4()}/profile').status_code, 404)
        self.assertEqual(self.bob.get('/api/users/not-a-uuid/profile').status_code, 404)
        self.assertEqual(self.anonymous.get(f'/api/users/{self.alice_id}/profile').status_code, 401)

    def test_author_page_lists_likes_and_saves_the_viewer_may_see(self):
        public = self.make_video(self.alice_id)
        private = self.make_video(self.alice_id, 'private')
        for video in (public, 'preset-beta-b1'):
            self.carol.put(f'/api/videos/{video}/like')
            self.carol.put(f'/api/videos/{video}/save')
        from backend.database import database
        carol_id = self.carol.get('/api/auth/me').json()['user']['id']
        with database() as db:   # carol liked alice's video before it turned private
            db.execute("INSERT INTO video_likes(user_id, video_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                       (carol_id, private))
        url = f'/api/users/{carol_id}/page'
        hidden = self.bob.get(url).json()
        self.assertIsNone(hidden['likes'])   # Library off by default
        self.assertIsNone(hidden['saves'])
        self.carol.patch('/api/profile/privacy', json={'account_visibility': 'public', 'calendar_visible': False,
                                                       'library_visible': True, 'likes_visible': True, 'saves_visible': True})
        try:
            shown = self.bob.get(url).json()
            self.assertEqual([v['id'] for v in shown['likes']], [public])   # no sample, no private video
            self.assertEqual([v['id'] for v in shown['saves']], [public])
            self.assertEqual(shown['likes'][0]['username'], 'phase2alice')
            self.assertIn(private, [v['id'] for v in self.alice.get(url).json()['likes']])  # owner of the video
        finally:
            self.carol.patch('/api/profile/privacy', json={'account_visibility': 'public', 'calendar_visible': False,
                                                           'library_visible': False, 'likes_visible': False,
                                                           'saves_visible': False})

    def test_wanted_routes_round_trip(self):
        self.assertEqual(self.bob.put('/api/routes/test-route/want').json(), {'wanted': True})
        self.assertEqual(self.bob.put('/api/routes/test-route/want').json(), {'wanted': True})
        self.assertEqual(self.bob.put('/api/routes/nope/want').status_code, 404)
        self.assertEqual([r['route_id'] for r in self.bob.get('/api/me/wanted-routes').json()['items']], ['test-route'])
        self.assertEqual(self.carol.get('/api/me/wanted-routes').json()['items'], [])
        self.assertEqual(self.bob.delete('/api/routes/test-route/want').json(), {'wanted': False})
        self.assertEqual(self.bob.get('/api/me/wanted-routes').json()['items'], [])


    # ----------------------------------------------------------- follows

    def test_following_video_feed_contains_only_followed_public_uploads(self):
        public = self.make_video(self.alice_id)
        private = self.make_video(self.alice_id, 'private')
        own_public = self.make_video(self.bob_id)
        self.bob.delete(f'/api/users/{self.alice_id}/follow')
        try:
            self.assertEqual(self.bob.put(f'/api/users/{self.alice_id}/follow').status_code, 200)
            response = self.bob.get('/api/videos?owned=false&following=true')
            self.assertEqual(response.status_code, 200, response.text)
            ids = {video['id'] for video in response.json()['items']}
            self.assertIn(public, ids)
            self.assertNotIn(private, ids)
            self.assertNotIn(own_public, ids)
            self.assertTrue(all(video['visibility'] == 'public' for video in response.json()['items']))
            self.bob.delete(f'/api/users/{self.alice_id}/follow')
            ids = {video['id'] for video in self.bob.get('/api/videos?owned=false&following=true').json()['items']}
            self.assertNotIn(public, ids)
            self.assertEqual(self.bob.get('/api/videos?owned=true&following=true').status_code, 422)
        finally:
            self.bob.delete(f'/api/users/{self.alice_id}/follow')

    def test_follow_is_idempotent_and_never_self(self):
        self.assertEqual(self.bob.put(f'/api/users/{self.alice_id}/follow').json(), {'following': True, 'follower_count': 1})
        self.assertEqual(self.bob.put(f'/api/users/{self.alice_id}/follow').json(), {'following': True, 'follower_count': 1})
        self.assertEqual(self.carol.put(f'/api/users/{self.alice_id}/follow').json()['follower_count'], 2)
        self.assertEqual(self.alice.get(f'/api/users/{self.alice_id}/follow').json(), {'following': False, 'follower_count': 2})
        self.assertEqual(self.alice.put(f'/api/users/{self.alice_id}/follow').status_code, 422)
        self.assertEqual(self.alice.put(f'/api/users/{uuid4()}/follow').status_code, 404)
        self.assertEqual(self.alice.put('/api/users/not-a-uuid/follow').status_code, 404)
        self.assertEqual([u['id'] for u in self.bob.get('/api/me/following').json()['items']], [self.alice_id])
        self.assertEqual(self.alice.get('/api/me/following').json()['items'], [])
        self.assertEqual(self.bob.delete(f'/api/users/{self.alice_id}/follow').json(), {'following': False, 'follower_count': 1})
        self.assertEqual(self.bob.delete(f'/api/users/{self.alice_id}/follow').json(), {'following': False, 'follower_count': 1})
        self.carol.delete(f'/api/users/{self.alice_id}/follow')

    def test_following_does_not_unlock_private_videos(self):
        private = self.make_video(self.alice_id, 'private')
        self.bob.put(f'/api/users/{self.alice_id}/follow')
        try:
            self.assertEqual(self.bob.get(f'/api/videos/{private}').status_code, 404)
            self.assertEqual(self.bob.get(f'/api/videos/{private}/comments').status_code, 404)
            self.assertNotIn(private, [v['id'] for v in self.bob.get('/api/videos?owned=false').json()['items']])
        finally:
            self.bob.delete(f'/api/users/{self.alice_id}/follow')

    def test_my_social_stats_use_persistent_social_rows(self):
        video = self.make_video(self.alice_id)
        before = self.alice.get('/api/me/social-stats').json()
        self.bob.put(f'/api/videos/{video}/like')
        self.bob.put(f'/api/videos/{video}/save')
        self.bob.put(f'/api/users/{self.alice_id}/follow')
        try:
            after = self.alice.get('/api/me/social-stats')
            self.assertEqual(after.status_code, 200, after.text)
            self.assertEqual(after.json(), {
                'likes_received': before['likes_received'] + 1,
                'saves_received': before['saves_received'] + 1,
                'followers': before['followers'] + 1,
                'following': before['following'],
            })
            bob = self.bob.get('/api/me/social-stats').json()
            self.assertGreaterEqual(bob['following'], 1)
            self.assertEqual(self.anonymous.get('/api/me/social-stats').status_code, 401)
            # A visibility change hides the video from other pages but does not
            # erase the owner's lifetime received-interaction counts.
            self.set_visibility(video, 'private')
            self.assertEqual(self.alice.get('/api/me/social-stats').json(), after.json())
        finally:
            self.set_visibility(video, 'public')
            self.bob.delete(f'/api/users/{self.alice_id}/follow')
            self.bob.delete(f'/api/videos/{video}/save')
            self.bob.delete(f'/api/videos/{video}/like')


if __name__ == '__main__':
    unittest.main()
