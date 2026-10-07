data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
  filter {
    name   = "default-for-az"
    values = ["true"]
  }
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

# No inbound rules at all: access goes through Tailscale, which only needs outbound.
resource "aws_security_group" "dev" {
  name_prefix = "${var.hostname}-"
  description = "Tickeasy dev server: no inbound, all outbound"
  vpc_id      = data.aws_vpc.default.id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  lifecycle {
    create_before_destroy = true
  }
}

# One credential per service, generated once and kept in the (local) state.
resource "random_password" "service" {
  for_each = toset([
    "postgres", "mongo", "redis", "elastic", "kibana_system", "minio", "grafana",
  ])

  length  = 24
  special = false
}

# Single-use key, only needed for the first boot of the server.
resource "tailscale_tailnet_key" "server" {
  description   = "${var.hostname} bootstrap"
  reusable      = false
  ephemeral     = false
  preauthorized = true
  expiry        = 3600
  tags          = [var.tailscale_tag]
}

resource "aws_instance" "dev" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  subnet_id              = data.aws_subnets.default.ids[0]
  vpc_security_group_ids = [aws_security_group.dev.id]

  # The data disk is part of the instance, so `destroy` removes it with the server.
  root_block_device {
    volume_type = "gp3"
    volume_size = var.root_volume_gb
    encrypted   = true
  }

  ebs_block_device {
    device_name           = "/dev/sdf"
    volume_type           = "gp3"
    volume_size           = var.data_volume_gb
    encrypted             = true
    delete_on_termination = true
  }

  # Containers must not be able to reach the instance metadata service.
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  user_data = templatefile("${path.module}/templates/cloud-init.yaml.tftpl", {
    bootstrap = templatefile("${path.module}/templates/bootstrap.sh.tftpl", {
      hostname      = var.hostname
      tailscale_tag = var.tailscale_tag
      auth_key      = tailscale_tailnet_key.server.key
    })
    env = templatefile("${path.module}/templates/env.tftpl", {
      hostname  = var.hostname
      passwords = { for k, v in random_password.service : k => v.result }
    })
  })

  tags = {
    Name = var.hostname
  }

  # A new AMI or a changed script must not silently rebuild the server and wipe its data.
  lifecycle {
    ignore_changes = [ami, user_data]
  }
}
