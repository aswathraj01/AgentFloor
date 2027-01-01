"""Metadata fixtures only. Never contact a service."""
import unittest
from unittest.mock import patch
import readiness


class Readiness(unittest.TestCase):
    @patch('readiness.http.client.HTTPConnection')
    def test_fixed_metadata_only(self, connect):
        client = connect.return_value
        response = client.getresponse.return_value
        response.status = 200
        response.read.side_effect = [b'{"models":[{"name":"unit:1"}]}',
                                     b'{"capabilities":["completion","tools"]}']
        readiness.require_model('unit:1')
        self.assertEqual(connect.call_count, 2)
        for call in connect.call_args_list:
            self.assertEqual(call.args, ('127.0.0.1', 11434))
        self.assertEqual([c.args[:3] for c in client.request.call_args_list],
                         [('GET', '/api/tags', None), ('POST', '/api/show', '{"model": "unit:1"}')])

    @patch('readiness.metadata')
    def test_fail_closed(self, metadata):
        with self.assertRaises(ValueError):
            readiness.require_model('unit:cloud')
        metadata.assert_not_called()
        for info in [{}, {'capabilities':['completion']}, {'capabilities':'completion tools'},
                     {'capabilities':['completion','tools'], 'remote_host':'example'}]:
            metadata.side_effect = [{'models':[{'name':'unit:1'}]}, info]
            with self.assertRaises(readiness.Unavailable):
                readiness.require_model('unit:1')

    @patch('readiness.http.client.HTTPConnection')
    def test_no_redirect_or_raw_error(self, connect):
        response = connect.return_value.getresponse.return_value
        for status, raw in [(302,b'PRIVATE'), (200,b'PRIVATE'), (200,b'x'*2000001)]:
            response.status, response.read.return_value = status, raw
            with self.assertRaises(readiness.Unavailable) as caught:
                readiness.require_model('unit:1')
            self.assertNotIn('PRIVATE', str(caught.exception))
        self.assertEqual(connect.call_count, 3)
