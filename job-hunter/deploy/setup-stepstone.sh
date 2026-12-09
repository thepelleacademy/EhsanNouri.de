#!/usr/bin/env bash
# Run once on the server as root:  sudo bash setup-stepstone.sh
# Installs the StepStone search (StepStone does not answer GitHub's servers) as a daily cron job of the
# deploy user. Result: /opt/job-hunter-stepstone/stepstone.json, which the GitHub workflow copies over SSH.
set -euo pipefail

DEPLOY_USER="${DEPLOY_USER:-deploy}"
DIR=/opt/job-hunter-stepstone
REPO=https://github.com/thepelleacademy/EhsanNouri.de.git

apt-get install -y -qq git python3-venv >/dev/null
mkdir -p "$DIR"
chown "$DEPLOY_USER:$DEPLOY_USER" "$DIR"

sudo -u "$DEPLOY_USER" bash -s <<EOS
set -euo pipefail
cd "$DIR"
if [ ! -d repo/.git ]; then
  git clone -q --depth 1 --filter=blob:none --sparse "$REPO" repo
  git -C repo sparse-checkout set job-hunter
fi
git -C repo pull -q --ff-only
[ -d venv ] || python3 -m venv venv
venv/bin/pip install -q -r repo/job-hunter/requirements.txt
EOS

cat > "$DIR/run.sh" <<EOS
#!/usr/bin/env bash
# daily: update the code, then search StepStone (settings: job-hunter/profile.yaml -> stepstone)
cd "$DIR"
git -C repo pull -q --ff-only || true
cd repo/job-hunter && "$DIR/venv/bin/python" -m hunter stepstone --out "$DIR/stepstone.json" --days 7
EOS
chmod 755 "$DIR/run.sh"
chown "$DEPLOY_USER:$DEPLOY_USER" "$DIR/run.sh"

# 17:15 Berlin time, before the GitHub run after 18:00
( crontab -u "$DEPLOY_USER" -l 2>/dev/null | grep -v -e job-hunter-stepstone -e "^CRON_TZ=Europe/Berlin$" || true
  echo "CRON_TZ=Europe/Berlin"
  echo "15 17 * * * $DIR/run.sh >> $DIR/run.log 2>&1  # job-hunter-stepstone"
) | crontab -u "$DEPLOY_USER" -

echo "Installed. First test run now (takes 1-4 minutes):"
sudo -u "$DEPLOY_USER" "$DIR/run.sh" && echo "OK" || echo "StepStone returned no jobs — send me the output above"
