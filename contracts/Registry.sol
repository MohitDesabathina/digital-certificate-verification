// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.30;

import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

contract Registry {
    error AdminOnly();
    error InvalidAddress();
    error Unchanged();
    error Inactive();
    error InvalidRoot();
    error Duplicate();
    error NotMember();
    error AlreadyRevoked();

    enum State { Unknown, Valid, Suspended, Revoked }

    address public immutable admin = msg.sender;
    mapping(address => bool) public active;
    mapping(address => mapping(bytes32 => bool)) public anchored;
    mapping(address => mapping(bytes32 => bool)) public revoked;

    event IssuerChanged(address indexed issuer, bool enabled);
    event BatchIssued(address indexed issuer, bytes32 indexed root);
    event Revoked(address indexed issuer, bytes32 indexed commitment);

    function setIssuer(address issuer, bool enabled) external {
        if (msg.sender != admin) revert AdminOnly();
        if (issuer == address(0)) revert InvalidAddress();
        if (active[issuer] == enabled) revert Unchanged();
        active[issuer] = enabled;
        emit IssuerChanged(issuer, enabled);
    }

    function issue(bytes32 root) external {
        if (!active[msg.sender]) revert Inactive();
        if (root == bytes32(0)) revert InvalidRoot();
        if (anchored[msg.sender][root]) revert Duplicate();
        anchored[msg.sender][root] = true;
        emit BatchIssued(msg.sender, root);
    }

    function member(address issuer, bytes32 root, bytes32 commitment, bytes32[] calldata proof)
        private view returns (bool)
    {
        if (!anchored[issuer][root]) return false;
        // OpenZeppelin StandardMerkleTree uses double-hashed ABI encoded leaves.
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(issuer, commitment))));
        return MerkleProof.verifyCalldata(proof, root, leaf);
    }

    function revoke(bytes32 root, bytes32 commitment, bytes32[] calldata proof) external {
        if (!member(msg.sender, root, commitment, proof)) revert NotMember();
        if (revoked[msg.sender][commitment]) revert AlreadyRevoked();
        revoked[msg.sender][commitment] = true;
        emit Revoked(msg.sender, commitment);
    }

    function status(address issuer, bytes32 root, bytes32 commitment, bytes32[] calldata proof)
        external view returns (State)
    {
        if (!member(issuer, root, commitment, proof)) return State.Unknown;
        if (revoked[issuer][commitment]) return State.Revoked;
        return active[issuer] ? State.Valid : State.Suspended;
    }
}
