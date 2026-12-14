param(
  [string]$Name = "style-atlas",
  [string]$Visibility = "public"
)
$ErrorActionPreference = "Stop"
$env:Path = "$env:ProgramFiles\GitHub CLI;" + $env:Path

$owner = (gh api user --jq .login)
if (-not $owner) { throw "Not authenticated. Run: gh auth login" }
Write-Host "owner: $owner"

if (-not (git remote get-url origin 2>$null)) {
  gh repo create "$Name" --$Visibility --source . --remote origin --push --description "Style Atlas - bilingual world visual-style catalogue (1,827 entries, 1,745 reference images)"
} else {
  git push -u origin main
}

# enable GitHub Pages from main / root
try {
  gh api -X POST "repos/$owner/$Name/pages" -f "source[branch]=main" -f "source[path]=/" | Out-Null
  Write-Host "Pages enabled"
} catch {
  Write-Host "Pages may already be enabled: $($_.Exception.Message)"
}

gh api "repos/$owner/$Name/pages" --jq '.html_url' 
Write-Host "Site: https://$owner.github.io/$Name/"