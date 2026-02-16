# CLI & Linux Fundamentals – Crisp Guide (Complete Course)

Beginner to Advanced guide for Command Line Interface (CLI) and Linux. Read top-to-bottom. Practice in `~/cli-lab`. Now includes SSH, Scripting, Advanced Networking, and System Monitoring.

## 1. CLI & Linux Intro

**CLI**: Text-based computer control via commands. Faster/scriptable than GUI; key for servers/dev.

**Why Linux?** Powers servers/clouds; free/open-source. CLI offers precise control.

**Start**: Open Terminal (Linux/macOS) or WSL (Windows). Try `echo "Hello CLI!"`.

**Linux Essentials**:
- Kernel: OS core (hardware/process mgmt).
- Distro: Ubuntu (easy), Fedora, Arch.
- Filesystem: All as files.
- Root: Full access (`sudo`).

## 2. Mental Model

```
You → Type cmd (e.g., ls -la)
Terminal (window) → Passes text
Shell (bash/zsh) → Parses/expands/executes
Kernel → Runs process
Output back: Program → Shell → Terminal → You
```

Shell interprets; kernel runs.

## 3. Terms – Grouped Tables

### 3.1 CLI/System Core

| Term     | Def                                                        | Ex                    | Tip                                      |
|----------|------------------------------------------------------------|-----------------------|------------------------------------------|
| CLI      | Text cmd interface                                         | `ls` lists files      | Essential for automation                 |
| Terminal | Cmd input/output window                                    | GNOME Terminal        | UI layer; customize fonts                |
| Shell    | Cmd interpreter                                            | bash, zsh             | `echo $SHELL` to check                   |
| Prompt   | Input-waiting line                                         | `user@host:~$`        | `$` user; `#` root                       |
| Command  | Action/program                                             | `cd`, `mkdir`         | Use `--help`                             |
| Argument | Cmd target                                                 | `ls /etc`             | "What"                                   |
| Option   | Behavior modifier                                          | `-l`, `--all`         | Short/long; combine `-la`                |
| Kernel   | OS core                                                    | Indirect interaction  | Manages everything                       |

### 3.2 Filesystem/Navigation

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Filesystem      | File/dir tree                                              | Starts at /           | `tree` for viz                           |
| Root Dir        | Top folder (/)                                             | `/bin`                | Absolute paths start here                |
| Home Dir        | User folder (~)                                            | `~/Docs`              | `cd ~` home                              |
| Abs Path        | From root                                                  | `/home/user/file`     | Precise                                  |
| Rel Path        | From current                                               | `../docs`             | Convenient; . current, .. parent         |
| Curr Dir        | Now location (.)                                           | `./script`            | Default for cmds                         |
| Parent Dir      | Up one ( .. )                                              | `cd ..`               | Up tree                                  |
| Hidden File     | Starts with .                                              | `.bashrc`             | `ls -a` to see                           |

### 3.3 Users/Groups/Permissions

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| User            | Account owning files/procs                                 | `whoami` → "alice"    | `id` for details                         |
| Group           | Shared perms set                                           | `developers`          | `groups` lists yours                     |
| Root            | Full-access user                                           | `sudo cmd`            | Careful use                              |
| Permissions     | r/w/x rules                                                | `rwxr-xr--`           | `ls -l` views                            |
| Owner (u)       | File user                                                  | `ls -l` first name    | `chown` changes                          |
| Group (g)       | File group                                                 | `ls -l` second name   | `chgrp` changes                          |
| Others (o)      | Everyone else                                              | Last triplet          | Public default                           |
| Read (r)        | View content                                               | For `cat`             | Required to open                         |
| Write (w)       | Modify/delete                                              | For edit/`rm`         | Dir w allows content del                 |
| Execute (x)     | Run/enter                                                  | `./script`            | Scripts/dirs need x                      |

### 3.4 Processes/Execution

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Process         | Running program                                            | Cmd spawns one        | `ps aux` lists                           |
| PID             | Unique process num                                         | 12345                 | `kill PID`                               |
| Foreground      | Blocks terminal                                            | `sleep 10`            | Ctrl+C stops                             |
| Background      | Runs without block                                         | `sleep &`             | `jobs` sees                              |
| Job             | Shell-managed proc                                         | `jobs` list           | `fg %1` / `bg %1`                        |
| Signal          | Proc message                                               | Ctrl+C = INT          | `kill -9` force                          |
| Daemon          | No-terminal bg proc                                        | nginx                 | `systemctl status`                       |

### 3.5 Advanced/Misc

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Redirection     | I/O to/from files                                          | `> out.txt`           | Logs/automation                          |
| Pipe            | Cmd output → next input                                    | `ls | grep`           | Chain cmds                               |
| Wildcard        | File pattern                                               | `*`, `?`              | `rm *.tmp`                               |
| Variable        | Shell stored value                                         | `$PATH`               | `export VAR=val`                         |
| PATH            | Cmd search dirs                                            | `echo $PATH`          | Add: `export PATH+=:/bin`                |
| Alias           | Cmd shortcut                                               | `alias ll=ls -la`     | In ~/.bashrc                             |
| Env Var         | Settings to procs                                          | `EDITOR=nano`         | `printenv` all                           |
| Pkg Mgr         | Install/update sw                                          | apt (Ubuntu)          | See sec 12                               |

### 3.6 Networking Terms

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| IP Address      | Device network ID (IPv4/IPv6)                              | 192.168.1.1           | Unique; `ip a` shows                     |
| Port            | Service endpoint (0-65535)                                 | 80 (HTTP)             | Apps listen; `ss -tuln` lists            |
| TCP/UDP         | Protocols (TCP reliable, UDP fast)                         | TCP for web           | TCP handshakes; UDP video                |
| DNS             | Domain to IP resolver                                      | google.com → IP       | `dig` queries                            |
| Interface       | Network adapter (eth0, wlan0)                              | eth0 wired            | `ip link` lists                          |
| Gateway         | Route to other networks                                    | 192.168.1.1 router    | `ip route` shows default                 |
| Subnet          | Local network range                                        | 192.168.1.0/24        | Groups devices; `ip a` shows             |
| Firewall        | Traffic control rules                                      | ufw/iptables          | `ufw status` on Ubuntu                   |
| MAC Address     | Hardware interface ID                                      | 00:1A:2B:3C:4D:5E     | Layer 2; `ip link show`                  |
| ARP             | IP to MAC mapping protocol                                 | Maps local IPs        | `arp -a` shows cache                     |
| DHCP            | Auto IP assignment protocol                                | Assigns IP/ gateway   | `dhclient` renews; server: dhcpd         |
| MTU             | Max packet size                                            | 1500 bytes default    | `ip link set mtu 9000`                   |
| ICMP            | Control msgs (ping uses)                                   | Echo request/reply    | Blocked by firewalls often               |
| TTL             | Packet lifetime (hops)                                     | 64 default            | Decrements per router; traceroute uses   |
| Routing Table   | Paths to networks                                          | Default route         | `ip route show`                          |
| Nameserver      | DNS server                                                 | 8.8.8.8 Google        | In /etc/resolv.conf                      |
| Latency         | Delay in transmission                                      | 50ms ping             | Measured by ping/mtr                     |
| Bandwidth       | Data rate                                                  | 100Mbps               | Test with iperf                          |
| NAT             | Address translation (private to public)                    | Router NAT            | `iptables -t nat` rules                  |

### 3.7 Scripting & Shell Language Terms 

These cover shell as a programming tool, including basics for writing scripts.

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Script          | File with shell cmds to run automatically                  | myscript.sh           | Start with #!/bin/bash; `chmod +x` to run|
| Shebang         | First line specifying interpreter                          | #!/bin/bash           | Tells kernel which shell to use          |
| Loop            | Repeat cmds (for/while/until)                              | for i in 1 2; do echo $i; done | Automate repetitive tasks                |
| Conditional     | If/then/else decision                                      | if [ $x -eq 1 ]; then echo yes; fi | Branch logic                             |
| Function        | Reusable code block                                        | func() { echo hi; }   | Organize scripts; call with func         |
| Exit Status     | Cmd success code (0=success)                               | $? after cmd          | Check with if [ $? -eq 0 ]               |
| Stdout          | Normal output stream                                       | echo to screen        | Redirect with >                          |
| Stdin           | Input stream                                               | read from keyboard    | Redirect with <                          |
| Stderr          | Error output stream                                        | Errors to screen      | Redirect with 2>                         |
| Here Document   | Multi-line input redirect                                  | cat <<EOF text EOF    | Inline multi-line data                   |
| Command Sub     | Cmd in $() for output as string                            | date=$(date)          | Embed results in vars                    |
| Brace Expansion | Generate patterns                                          | echo {1..3}           | Quick lists: 1 2 3                       |

### 3.8 System Info & Hardware Terms 

These relate to querying system details, resources, and hardware.

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Uptime          | Time system running                                        | uptime cmd            | Shows load average too                   |
| Load Average    | CPU/memory pressure (1/5/15 min)                           | 0.5 1.0 2.0           | High = busy system                       |
| CPU             | Central processing unit                                    | Multi-core            | `lscpu` details                          |
| RAM             | Random access memory                                       | 8GB                   | `free -h` usage                          |
| Disk            | Storage (HDD/SSD)                                          | /dev/sda              | `lsblk` lists                            |
| Mount Point     | Where filesystem attaches                                  | /mnt/usb              | `mount` shows; `df -h` space             |
| Inode           | File metadata structure                                    | Unique per file       | `ls -i` shows; df -i usage               |
| Kernel Module   | Loadable code for hardware/drivers                         | modprobe usbhid       | `lsmod` lists loaded                     |
| Syslog          | System log messages                                        | /var/log/syslog       | `journalctl` views (systemd)             |
| Proc Filesystem | Virtual FS for kernel/process info                         | /proc/cpuinfo         | Read-only; cat /proc/meminfo             |

### 3.9 Security & Access Terms 

These expand on permissions with more security concepts.

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Sudoers         | File defining sudo privileges                               | /etc/sudoers          | Edit with visudo                         |
| SELinux         | Mandatory access control system                            | Enforcing mode        | `sestatus` checks                        |
| AppArmor        | Security module for app confinement                        | Profiles in /etc      | `aa-status` views                        |
| Cryptography    | Data encryption/protection                                 | openssl enc           | For files: gpg                           |
| Hash            | One-way data fingerprint                                   | sha256sum file        | Verify integrity                         |
| Keypair         | Public/private keys for auth/encrypt                       | ssh-keygen            | ~/.ssh/id_rsa                            |
| PAM             | Pluggable auth modules                                     | /etc/pam.d            | Handles login auth                       |
| Chroot          | Change root dir for process                                | chroot /newroot       | Isolate environments                     |
| Umask           | Default perm mask for new files                            | umask 022             | 777 - umask = default                    |
| Setuid          | Run with owner perms (bit)                                 | chmod u+s file        | For privileged cmds like passwd          |

### 3.10 Filesystem Extras & Links 

More on filesystem structure and special files.

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Symlink         | Pointer to another file/path                               | ln -s target link     | `ls -l` shows l type                     |
| Hard Link       | Multiple names for same inode                              | ln target link        | Shares data; rm one keeps others         |
| Block Device    | Storage device (reads blocks)                              | /dev/sda              | `fdisk -l` lists                         |
| Char Device     | Character stream device                                    | /dev/tty              | Input/output like keyboard               |
| FIFO            | Named pipe for inter-process comm                          | mkfifo mypipe         | cat < mypipe & echo > mypipe             |
| Socket          | Endpoint for comm (file-like)                              | /run/mysqld.sock      | For local network-like comm              |
| Mount           | Attach filesystem to tree                                  | mount /dev/sdb /mnt   | `umount` detaches                        |
| Fstab           | File for auto-mounts at boot                               | /etc/fstab            | UUID=xxx /mnt ext4 ...                   |
| Quota           | Disk usage limits per user/group                           | quota -u user         | Set with edquota                         |
| ACL             | Access control lists (extra perms)                         | setfacl -m u:bob:r file | Beyond standard u/g/o                    |

### 3.11 Boot & Services Terms 

Basics of system startup and managed services.

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Bootloader      | Loads kernel at startup                                    | GRUB                  | Config in /boot/grub                     |
| Init            | First process (PID 1)                                      | systemd               | Manages services                         |
| Runlevel        | System state (e.g., multi-user)                            | runlevel cmd          | Legacy; systemd uses targets             |
| Target          | Systemd runlevel equivalent                                | graphical.target      | `systemctl get-default`                  |
| Service         | Managed daemon/unit                                        | nginx.service         | `systemctl start/stop`                   |
| Journal         | Systemd log storage                                        | journalctl            | `journalctl -u nginx`                    |
| Reboot          | Restart system                                             | reboot cmd            | Graceful shutdown first                  |
| Halt            | Stop system without power off                              | halt cmd              | For maintenance                          |
| Kernel Param    | Boot-time settings                                         | GRUB_CMDLINE_LINUX    | Edit in /etc/default/grub                |
| Dmesg           | Kernel ring buffer logs                                    | dmesg | grep error      | Hardware boot info                       |

### 3.12 Environment & Config Terms 

Terms for setup, customization, and runtime environment.

| Term            | Def                                                        | Ex                    | Tip                                      |
|-----------------|------------------------------------------------------------|-----------------------|------------------------------------------|
| Profile         | Shell startup script for login                             | ~/.profile            | Sets env on login                        |
| Rc File         | Run commands file for interactive shell                    | ~/.bashrc             | Aliases/vars here                        |
| Export          | Make var available to child procs                          | export PATH=...       | Without, local only                      |
| Locale          | Language/region settings                                   | en_US.UTF-8           | `locale` shows; set LC_ALL               |
| Timezone        | System time zone                                           | America/New_York      | `timedatectl` sets                       |
| Cron            | Job scheduler                                              | crontab -e            | @daily script.sh                         |
| At              | One-time job scheduler                                     | at now +1 hour        | atq lists                                |
| History         | Cmd log                                                    | ~/.bash_history       | `history` views                          |
| Man Page        | Manual docs                                                | man ls                | Sections 1-8                            |
| Info Page       | Detailed GNU docs                                          | info coreutils        | Like man but hyperlinked                 |

## 4. Navigation/Filesystem

- `pwd`: Current path.
- `cd path`: Change dir (abs/rel; `~` home, `-` prev).
- `ls`: List; `-la` detailed/hidden, `-lh` sizes, `-R` recursive.
- `tree .`: Hierarchy viz (install).
- Key dirs: `/bin` cmds, `/etc` configs, `/var` logs, `/tmp` temp.

Tab auto-completes.

## 5. Users/Groups/Ownership

- `whoami`/`id`/`groups`: Self info.
- `su - user`/`sudo -i`: Switch.
- Common groups: sudo (admin), docker.
- `passwd`: Change pw.
- Ownership: `ls -l` shows; `chown user:group file` changes (`-R` recursive).

Ex: Share: `chown -R alice:developers /shared`.

## 6. Permissions

`ls -l`: `-rwxr-xr--` (type, u g o).

- Types: `-` file, `d` dir, `l` symlink.
- Modes: 755=rwxr-xr-x (execs), 644=rw-r--r-- (files).
- `chmod 755 file` numeric; `u+x` symbolic.
- `stat file`: Timestamps.

Dirs need x for `cd`.

## 7. File Ops

- Create: `touch file`, `mkdir -p dir/sub`.
- Copy: `cp src dest`, `-r` recursive, `-a` preserve.
- Move/Rename: `mv old new`.
- Delete: `rm file`, `-r` dir, `-rf` force (danger!).
- View: `cat` small, `less` pager (/search, q quit), `head -n10`, `tail -f` live.
- Edit: `nano` easy, `vim` advanced.

## 8. Redir/Pipes/Wildcards

- Redir: `> out` overwrite, `>>` append, `2>` errors, `<` input.
- Pipes: `ls | grep ".py"`, `ps | grep | wc -l`.
- Wildcards: `*.txt` all txt, `temp??.log`, `file[1-5].png`.

## 9. Text Proc/Search

- `grep "error" log` (-i case, -r recursive).
- `sort file | uniq -c`.
- `cut -d: -f1 /etc/passwd`, `awk '{print $1}'`, `sed 's/old/new/g'`.
- `find . -name "*.py" -size +10k`.
- `locate file` (fast; `updatedb` first).

## 10. Processes/Jobs/Signals

- View: `ps aux`, `top` live, `htop` interactive.
- Kill: `kill PID`, `-9` force, `pkill -f pattern`.
- Jobs: `cmd &` bg, Ctrl+Z suspend, `bg/fg/jobs`.
- Signals: Ctrl+C INT, Ctrl+Z stop.
- Daemons: `systemctl status service`.

Resources: `free -h` mem, `df -h` disk, `du -sh * | sort -h` sizes.

## 11. Vars/Aliases/History/Custom

- `export NAME=val`, `echo $NAME`.
- PATH: Add for custom cmds.
- `alias ll='ls -la'` in ~/.bashrc.
- History: Ctrl+R search, `!!` repeat, `history | grep`.
- Func: `mkcd() { mkdir -p "$1" && cd "$1"; }`.

## 12. Package Management

Pkg mgrs install/update/remove sw from repos.

**Core**:
- Repo: Sw source.
- Update: Refresh lists.
- Upgrade: Update pkgs.
- Search/Install/Remove.

**apt (Ubuntu)**:
```bash
sudo apt update
sudo apt upgrade
sudo apt install git
sudo apt remove git  # keep configs
sudo apt purge git   # + configs
sudo apt autoremove
apt search python
apt show git
```

**dnf (Fedora)**:
```bash
sudo dnf update
sudo dnf install git
sudo dnf remove git
sudo dnf autoremove
dnf search python
dnf info git
```

**pacman (Arch)**:
```bash
sudo pacman -Syu
sudo pacman -S git
sudo pacman -Rns git
pacman -Ss python
pacman -Si git
sudo pacman -Sc  # clean cache
```

**apk (Alpine)**:
```bash
sudo apk update
sudo apk upgrade
sudo apk add git
sudo apk del git
apk search python
apk info git
```

**brew (macOS)**:
```bash
brew update
brew upgrade
brew install git
brew uninstall git
brew search python
brew info git
brew cleanup
```

**Tips**: Add repos carefully. Flatpak/Snap for universal. Ex: Ubuntu dev: `sudo apt install -y git python3 vim`.

## 13. Networking Basics – Expanded

Linux networking via CLI: Diagnose/connect/manage.

**Key Cmds & Uses**:

- **Interfaces/IPs**: `ip a` or `ip addr show` (IPs, status); `ip link` (devices up/down); `ifconfig` (deprecated, use ip); `ethtool eth0` (speed/duplex).
- **Routing**: `ip route` (gateways/tables); `route` (older); `ip route add` (add route).
- **Connectivity**: `ping google.com` (test reach/ICMP); `ping -c 4 8.8.8.8` (count limit); `traceroute google.com` (path hops); `mtr google.com` (ping+traceroute).
- **Ports/Services**: `ss -tuln` (TCP/UDP listening; netstat -tuln older); `ss -tulp` (+ processes); `lsof -i :80` (port 80 users).
- **DNS**: `dig google.com` (query); `nslookup google.com` (resolve); `host 8.8.8.8` (reverse); `cat /etc/resolv.conf` (nameservers).
- **Downloads/HTTP**: `curl -O url` (download); `wget url` (download); `curl ifconfig.me` (public IP); `curl -I url` (headers); `curl -v` (verbose debug).
- **Remote Access**: `ssh user@host` (connect); `scp file user@host:/path` (copy); `rsync -av src user@host:dest` (sync).
- **Firewall**: `ufw status` (Ubuntu); `ufw allow 22/tcp` (open SSH); `iptables -L` (rules); `firewall-cmd --list-all` (Fedora); `ipset` (IP sets for rules).
- **Wireless**: `nmcli dev wifi list` (scan); `nmcli con up id "SSID"` (connect); `iwconfig` (wireless info).
- **Stats/Monitor**: `netstat -s` (summary); `iftop` (bandwidth, install); `tcpdump -i eth0` (packet capture, sudo); `iperf3 -s` (bandwidth server); `nmap host` (scan ports).
- **Advanced**: `arp -a` (ARP cache); `dhclient` (renew DHCP); `ipcalc 192.168.1.0/24` (subnet calc, install).

**Troubleshoot Flow**: 1. Interfaces (`ip a`). 2. Ping local/router. 3. Ping external. 4. Traceroute. 5. DNS. 6. Ports/firewall.

Ex: Test: `ping -c 3 8.8.8.8 && curl google.com`.

## 14. SSH & Remote Access

Secure Shell (SSH) is the standard for remote server administration.

**Basic Usage**:
- Connect: `ssh user@ip`
- Specify port: `ssh -p 2222 user@ip`
- Run command: `ssh user@ip "ls -la /var"`

**Key Setup**:
1. **Generate Keys**: `ssh-keygen -t ed25519 -C "email@example.com"` (Creates `~/.ssh/id_ed25519` private & `.pub` public).
2. **Copy ID**: `ssh-copy-id user@ip` (Now login without password).
3. **Config File**: Edit `~/.ssh/config` for shortcuts:
   ```
   Host myserver
     HostName 192.168.1.10
     User admin
     IdentityFile ~/.ssh/mykey
   ```
   Now just type: `ssh myserver`

**File Transfer**:
- `scp file.txt user@ip:~/` (Push)
- `scp user@ip:~/file.txt .` (Pull)
- `rsync -avz local_dir user@ip:~/remote_dir` (Efficient sync)

**Tunneling**:
- Local Fwd: `ssh -L 8080:localhost:80 user@server` (Access server's localhost:80 on your 8080).

## 15. Advanced Process Management

Deep dive into controlling what runs on your system.

- **Priority**: `nice -n 10 cmd` (Start with lower priority). `renice +5 PID` (Change running).
- **Backgrounding**:
    - Ctrl+Z suspends.
    - `bg` resumes in background.
    - `fg` brings to foreground.
- **Persistence**: `nohup cmd &` or use `tmux`/`screen` sessions (keeps running after logout).
- **Signals**:
    - `kill -15 PID` (SIGTERM - polite stop).
    - `kill -9 PID` (SIGKILL - force stop).
    - `kill -HUP PID` (Reload config).
- **Monitoring**: `htop` (better top), `glances` (all-in-one).

## 16. Shell Scripting Deep Dive

Automate tasks with Bash scripts.

**File**: properties.sh
```bash
#!/bin/bash

# Variables
NAME="World"
COUNT=5

# Functions
greet() {
    echo "Hello, $1!"
}

# Conditional
if [ "$COUNT" -gt 0 ]; then
    greet "$NAME"
else
    echo "No count."
fi

# Loop
echo "Counting:"
for i in {1..5}; do
    echo -n "$i "
done
echo

# User Input
read -p "Continue? (y/n) " ans
if [[ "$ans" == "y" ]]; then
    echo "Proceeding..."
fi
```
**Run**: `chmod +x properties.sh && ./properties.sh`

**Error Handling**:
- `set -e` (Exit immediately on error).
- `set -x` (Print commands as they run - debug).

## 17. System Monitoring & Logs

Keep your system healthy.

- **Disk**: `iostat -xz 1` (IO usage). `iotop` (Per process IO).
- **Memory**: `vmstat 1` (Virtual mem stats). `free -h`.
- **Network**: `iftop`, `nethogs` (Bandwidth per process).
- **Logs**:
    - `/var/log/syslog` or `messages`: General system.
    - `/var/log/auth.log`: Login attempts.
    - `dmesg -w`: Live kernel kernel buffer.
    - `journalctl -xe`: Systemd errors.
    - `journalctl -f`: Follow live logs.

## 18. Archive & Compression

Manage file sizes and groups.

- **Tar (Tape Archive)**: Group files.
    - Create: `tar -cvf archive.tar dir/`
    - Extract: `tar -xvf archive.tar`
    - View: `tar -tvf archive.tar`
- **Gzip (Compress)**:
    - Compress: `gzip file` -> `file.gz`
    - Unzip: `gunzip file.gz`
- **Combo (tar.gz)**:
    - Create: `tar -czvf archive.tar.gz dir/`
    - Extract: `tar -xzvf archive.tar.gz`
- **Zip**:
    - `zip -r archive.zip dir/`
    - `unzip archive.zip`
