"""Filesystem source contracts only: no app imports, runtime, API or DB calls."""
from pathlib import Path
import hashlib
import re
import unittest
ROOT = Path(__file__).resolve().parents[1]
EXPECTED = ['creche', 'kg1', 'kg2', 'nursery1', 'nursery2', 'primary1', 'primary2', 'primary3', 'primary4', 'primary5', 'jss1', 'jss2', 'jss3', 'ss1-general', 'ss2-science', 'ss2-arts', 'ss2-business', 'ss3-science', 'ss3-arts', 'ss3-business']
PROTECTED = {'resultSignInRequest': '49e8cddb3a9b0aada2c121ae131b66a7acb20e93a9960b9dd55be6c7faae8e6b', 'resultAuthRequest': '22972eb47bbb32962eec4359d3d9839491e0f56200ecd72484722337acce2810', 'resultDataRequest': '88e6485b45499ab7c67bf7691bcacca6ef4eec2793d78b545d4c66deea2c4aa2', 'centralUserFromPayload': '966fffeebb5051a19415a336d7f27ef28686d0f6e741541a8335e5b9eeba42c6', 'isCentralAuth': '930a5d411c31b4255479028b893f8fb476f9e98af0747e5a148bac714424b1cb', 'hasResultPermission': 'a96d6b52b2a52c6152986b8ca62916f7798adbc6d09eaba3cf53e93d678c6c70', 'hasResultManagementAccess': '5b51a6a7596744e460062545e86d5558cd0f076eb45bd19186597c05e3700214', 'canWriteResults': 'ceaee7d737e0f65440a75958a1078b5c325a54086360f63d09eefd9d767ddfe7', 'checkSession': '732fe40c5e549d09d27c88d0769f2dd8ff71b4cc420c1514e0739074caaec66b', 'doLogout': '6747f9aa989c2697bcb2b2553d8494dbc7d9547a8a5eed500c3dc75d5a2d504a', 'showAuthScreen': 'fded240be2cab3c0a138f95ee3e8413874d16c5e6a430d426e15bb331a604709', 'navTo': 'aa9dfa3f8fe29606b25ef4bf14d2a48680e58f08014294c1fb8f7f3127e1d657', 'enterClass': '1ed685e323c45d8860f01bb97779b683897704a6c865db724c2f675d279426d1', 'applyClassContext': '924552d97fdfffa92b7b423e14c731712cfb9bffce74ee3294abf1f454139f41', 'renderStaffWriteAccess': 'd5f21eec7eeb2cd422ef84b9bd97b7293b26a713712dee5469687bcf46328c05', 'setStaffWriteAccess': 'ec5201804a26d9c7bd5eda189b0ce56b48ade3558d6fd545365718313372b654', 'setAllStaffWriteAccess': '2c463229de63a0db369accc228f546f874ca8ac092d58f2f432d5235e49509d3', 'loadRegistrySettings': '4f77a1c08032232d99c88b0105ca08841aef82d2735ce7545e292f46caa3029f', 'renderAgentKeyClasses': '11b76ac147e0715f4a01fdfd836ee9ba5a945730aa6a65f0370c48cbc64936ae', 'seniorBroadsheetDepartments': 'dcce2ae1acab33eaf9d38d58a3cd5faa54d079a9b07059aeea3e69e3de3b5b74', 'populateCardSel': 'c79a072886d74b412d4c88d7af35b5104acdd49a62500d116349b663be5dabd1'}

def section(text, name):
    match = re.search(r'^function ' + name + r'\([^\n]*', text, re.M)
    assert match, name
    end = re.search(r'^function ', text[match.end():], re.M)
    return text[match.start():match.end()+end.start()] if end else text[match.start():]

def array(text, name):
    match = re.search(r'var ' + name + r'=\[([^;]*?)\];', text)
    assert match, 'missing ' + name
    return re.findall(r"'([^']+)'", match[1])

class Step1PresentationSourceContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = (ROOT / 'portal_core.html').read_text()

    def test_catalog_exact_membership_and_backing_keys(self):
        self.assertEqual(array(self.text, 'PRESENTATION_CLASSES'), EXPECTED)
        self.assertEqual(array(self.text, 'ALL_CLASSES'), EXPECTED[:14] + ['ss1-science','ss1-arts','ss1-commercial'] + EXPECTED[14:])
        for key in EXPECTED + ['ss1-science','ss1-arts','ss1-commercial']:
            self.assertRegex(self.text, r"'" + key + r"'\s*:\s*\{label:")
        for start, end in [(0,5),(5,10),(10,13),(13,20)]:
            self.assertIn(f'keys:PRESENTATION_CLASSES.slice({start},{end})', self.text)
        home = section(self.text, 'renderHome')
        self.assertNotIn('Choose department', home)
        self.assertIn('group.keys.forEach(', home)
        self.assertIn("var opts=[''].concat(PRESENTATION_CLASSES);", self.text)
        self.assertIn('subjectSelect.innerHTML=presentationClassOptions(subjectSelect.value)', self.text)
        card = section(self.text, 'renderCardHome')
        self.assertIn('PRESENTATION_CLASSES.map(function(k)', card)
        self.assertIn('var keys=Object.keys(DEPTS);', card)

    def test_actual_role_badge_and_presentation_labels(self):
        login = section(self.text, 'loginSuccess')
        self.assertIn("badge.textContent=String(user._access_role||'Unknown role').replace(/_/g,' ')", login)
        self.assertNotIn("badge.textContent='Results management'", login)
        self.assertNotIn("badge.textContent='Result access'", login)
        self.assertRegex(self.text, r"'ss1-general'\s*:\s*\{label:'SS1'")
        self.assertRegex(self.text, r"'ss1-commercial'\s*:\s*\{label:'SS1 Business'")

    def test_static_catalog_has_no_remote_class_label_loader(self):
        self.assertNotIn('loadResultClassCatalog', self.text)
        self.assertNotRegex(self.text, r"resultDataRequest\(\s*['\"]read\.classes['\"]")
        self.assertNotRegex(self.text, r'DEPTS\[key\]\.label\s*=')
        login = section(self.text, 'loginSuccess')
        self.assertIn('loadRemoteSettings({force:true}),', login)
        self.assertIn('loadResultSubjectCatalog()', login)

    def test_no_new_auth_dependencies_or_management_scope_changes(self):
        for name, digest in PROTECTED.items():
            with self.subTest(name=name):
                self.assertEqual(hashlib.sha256(section(self.text,name).encode()).hexdigest(), digest)
        self.assertNotIn('RESULT_AUTH_EPOCH', self.text)
        self.assertNotIn('canOutputReportCards', self.text)
        self.assertNotIn('canExportResults', self.text)

if __name__ == '__main__':
    unittest.main()
