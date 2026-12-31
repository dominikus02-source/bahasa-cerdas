import pathlib,json,subprocess,hashlib
root=pathlib.Path.home()/'baca-responsive-20261231'
assert (root/'marker').read_text().strip()=='BACA_RESPONSIVE_PREP_ONLY'
v=json.loads((root/'release-verified.json').read_bytes())
assert v['reviewOnly'] is True and v['privateCount']==53 and v['anonymousDenial'] is True and v['assetHashesVerified'] is True
assert v['expected']['qaRevision']=='464033ac296470f509fded32ddc09027c4cd229a'
info=json.loads(subprocess.check_output(['docker','inspect','baca-founder-responsive-next'],text=True,stderr=subprocess.DEVNULL))[0]
assert info['State']['Running']
for path,details in v['expected']['assets'].items():
 result=subprocess.check_output(['docker','exec','baca-founder-responsive-next','sha256sum','/app/'+path],text=True,stderr=subprocess.DEVNULL)
 assert result.split()[0]==details['newSha256']
# Retire only the short-lived transfer key and sealed reference copies. Do not
# alter the production session key, state, payload, source, or rollback.
for rel in ('transport-private.pem','responsive-download.cms','deploy-prep/responsive-download.cms.b64'):
 p=root/rel
 if p.exists(): assert p.is_file() and not p.is_symlink();p.unlink()
print('Temporary transport key and sealed reference retired; verified production state retained')
