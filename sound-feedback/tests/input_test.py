from pathlib import Path
import runpy
import unittest


class InputTest(unittest.TestCase):
    def test_evdev_layout_and_action_filter(self):
        module = runpy.run_path(str(Path(__file__).parents[1] / 'service/input.py'))
        event = module['EVENT']
        trace = [(1, 103, 1), (1, 352, 1), (1, 158, 1), (1, 172, 1),
                 (1, 102, 1), (1, 106, 0), (1, 106, 2), (1, 115, 1),
                 (1, 116, 1), (0, 103, 1)]
        wire = b''.join(event.pack(0, 0, *record) for record in trace)
        self.assertIn(event.size, (16, 24))
        self.assertEqual(list(module['actions'](wire)),
                         [b'MOVE\n', b'SELECT\n', b'BACK\n', b'HOME\n', b'HOME\n'])


if __name__ == '__main__':
    unittest.main()
