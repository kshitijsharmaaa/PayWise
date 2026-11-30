from datetime import datetime, timedelta
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken


class JwtAuthenticationTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='paywise-user',
            email='paywise@example.com',
            password='Correct-password-548!'
        )
        self.client = APIClient()
        cache.clear()

    def test_valid_credentials_issue_tokens(self):
        response = self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'paywise-user', 'password': 'Correct-password-548!'},
            format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_valid_email_and_password_issue_tokens(self):
        response = self.client.post(
            reverse('token_obtain_pair'),
            {'username_or_email': 'PAYWISE@example.com', 'password': 'Correct-password-548!'},
            format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn('access', response.data)

    def test_unknown_email_and_wrong_password_have_same_generic_error(self):
        unknown = self.client.post(
            reverse('token_obtain_pair'),
            {'username_or_email': 'missing@example.com', 'password': 'wrong'},
            format='json',
        )
        wrong_password = self.client.post(
            reverse('token_obtain_pair'),
            {'username_or_email': self.user.email, 'password': 'wrong'},
            format='json',
        )
        self.assertEqual(unknown.status_code, wrong_password.status_code, unknown.data)
        self.assertEqual(unknown.data, wrong_password.data, (unknown.data, wrong_password.data))
        self.assertEqual(unknown.data['detail'], 'Invalid username/email or password.')

    def test_unknown_username_and_wrong_password_have_same_response(self):
        unknown_user_response = self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'not-a-user', 'password': 'any-password'},
            format='json',
        )
        wrong_password_response = self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'paywise-user', 'password': 'wrong-password'},
            format='json',
        )
        self.assertEqual(unknown_user_response.status_code, wrong_password_response.status_code)
        self.assertEqual(unknown_user_response.data, wrong_password_response.data)

    def test_logout_blacklists_refresh_token(self):
        refresh = RefreshToken.for_user(self.user)
        self.client.force_authenticate(self.user)
        logged_out = self.client.post(reverse('token_logout'), {'refresh': str(refresh)}, format='json')
        self.assertEqual(logged_out.status_code, 204)
        self.client.force_authenticate(user=None)
        refreshed = self.client.post(reverse('token_refresh'), {'refresh': str(refresh)}, format='json')
        self.assertEqual(refreshed.status_code, 401)


class PasswordResetAPITests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='paywise-user',
            email='paywise@example.com',
            password='Current-password-854!'
        )
        self.client = APIClient()
        cache.clear()
        self.request_url = reverse('password_reset_request')
        self.confirm_url = reverse('password_reset_confirm')

    @override_settings(
        PASSWORD_RESET_EMAIL_CONFIGURED=True,
        DEFAULT_FROM_EMAIL='noreply@example.com',
        FRONTEND_URL='http://localhost:5173',
    )
    @patch('config.auth_views.send_mail')
    def test_request_response_does_not_reveal_if_email_is_registered(self, send_mail_mock):
        known = self.client.post(self.request_url, {'email': 'paywise@example.com'}, format='json')
        unknown = self.client.post(self.request_url, {'email': 'missing@example.com'}, format='json')

        self.assertEqual(known.status_code, 202)
        self.assertEqual(unknown.status_code, 202)
        self.assertEqual(known.data, unknown.data)
        self.assertTrue(known.data['email_delivery_configured'])
        send_mail_mock.assert_called_once()

    @override_settings(PASSWORD_RESET_EMAIL_CONFIGURED=False)
    @patch('config.auth_views.send_mail')
    def test_unconfigured_email_backend_returns_generic_confirmation(self, send_mail_mock):
        response = self.client.post(self.request_url, {'email': 'paywise@example.com'}, format='json')

        self.assertEqual(response.status_code, 202)
        self.assertFalse(response.data['email_delivery_configured'])
        send_mail_mock.assert_not_called()

    @override_settings(
        PASSWORD_RESET_EMAIL_CONFIGURED=True,
        DEFAULT_FROM_EMAIL='noreply@example.com',
        FRONTEND_URL='http://localhost:5173',
    )
    @patch('config.auth_views.send_mail')
    def test_reset_link_changes_password_and_cannot_be_reused(self, send_mail_mock):
        self.client.post(self.request_url, {'email': self.user.email}, format='json')
        message = send_mail_mock.call_args.args[1]
        reset_url = message.splitlines()[-1]
        query = parse_qs(urlsplit(reset_url).query)
        reset_data = {
            'uid': query['uid'][0],
            'token': query['token'][0],
            'new_password': 'A-new-secure-password-549!',
            'confirm_password': 'A-new-secure-password-549!',
        }

        response = self.client.post(self.confirm_url, reset_data, format='json')
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(reset_data['new_password']))

        reused_response = self.client.post(self.confirm_url, reset_data, format='json')
        self.assertEqual(reused_response.status_code, 400)
        self.assertEqual(reused_response.data['detail'], PasswordResetAPITests.invalid_link_message)

    @override_settings(PASSWORD_RESET_TIMEOUT=1)
    def test_expired_reset_token_is_rejected(self):
        uid = self._encoded_user_id()
        token = default_token_generator.make_token(self.user)
        expired_now = datetime.now() + timedelta(seconds=2)
        with patch.object(default_token_generator, '_now', return_value=expired_now):
            response = self.client.post(
                self.confirm_url,
                {
                    'uid': uid,
                    'token': token,
                    'new_password': 'A-new-secure-password-549!',
                    'confirm_password': 'A-new-secure-password-549!',
                },
                format='json',
            )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['detail'], self.invalid_link_message)

    def test_password_confirmation_and_strength_are_validated(self):
        uid = self._encoded_user_id()
        token = default_token_generator.make_token(self.user)
        mismatch = self.client.post(
            self.confirm_url,
            {'uid': uid, 'token': token, 'new_password': 'A-new-secure-password-549!', 'confirm_password': 'different'},
            format='json',
        )
        self.assertEqual(mismatch.status_code, 400)
        self.assertIn('confirm_password', mismatch.data)

        weak = self.client.post(
            self.confirm_url,
            {'uid': uid, 'token': token, 'new_password': 'password', 'confirm_password': 'password'},
            format='json',
        )
        self.assertEqual(weak.status_code, 400)
        self.assertIn('new_password', weak.data)

    def _encoded_user_id(self):
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode

        return urlsafe_base64_encode(force_bytes(self.user.pk))

    invalid_link_message = 'This password reset link is invalid or has expired. Request a new link.'
