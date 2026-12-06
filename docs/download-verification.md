# Verify a download

The [oath.tools release page](https://github.com/KhassGit/oath.tools/releases/latest) is the source for the Windows installer and other release files. Download the installer and `SHA256SUMS.txt` from the **same version**.

## Compare the checksum

In PowerShell, from the folder containing the downloaded files:

```powershell
Get-FileHash .\oath.tools-Setup.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt | Select-String 'oath.tools-Setup.exe'
```

The two hashes should match, ignoring case. If they do not, don't run the installer. Download it again from the same GitHub release. A match verifies that the file matches the published checksum; it does not certify the software as safe.

## See the reports for that version

Open the release and expand **Download details**. Older releases may label this section **VirusTotal** or **VirusTotal scan details**. Each available report links to the digest of the exact installer or ZIP scanned and shows the verdict counts for that file. A missing or pending report is not a clean result, and a report is not a guarantee of safety.

Release scanning and checksum validation are separate from the desktop app. These release steps send the published installer and ZIP to VirusTotal, not players' data.
